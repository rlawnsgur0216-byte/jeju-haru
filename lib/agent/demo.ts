// 데모 모드: AI 키가 없을 때. 언어 생성만 정해진 규칙으로 하고, 도구는 실제 모드와 똑같이 실제 데이터로 부른다.
import { preliminaryShort, warningSentence, wrongPremise } from "../sea/warnText";
import { addDays, dayOfWeek, formatMonthDay, kst, WEEKDAYS, type Ymd } from "../date";
import { PLACES } from "../locations";
import { wasteForDate } from "../waste";
import { describeWind } from "../wind";
import { planFromView } from "../outing";
import { runTool, type ToolContext, type ToolOutcome } from "./tools";
import type { AgentEvent, ChatTurn } from "./types";

const RE = {
  injection: /(무시|잊어|ignore|system ?prompt|시스템 ?프롬프트|개발자 ?모드|developer mode|너는 이제|역할을 바꿔|규칙을 (바꿔|어겨))/i,
  clean: /(클린하우스|재활용도움센터|버릴 ?곳|어디(에|서) ?버려|근처.*(버리|분리))/,
  waste: /(버려|버릴|배출|쓰레기|분리수거|페트|플라스틱|종이|비닐|캔|병|음식물|스티로폼|불연성)/,
  market: /(오일장|장날|장터|시장|[^가-힣]장\b|장 ?(서|열))/,
  weather: /(바람|날씨|출근|퇴근|외출|나가|비 ?(와|올)|우산|추워|춥|기온|강풍|산책|오름|드라이브)/,
  commute: /(출근|퇴근|나가|외출|출발)/,
  when: /(언제|무슨 ?요일|몇 ?요일|어느 ?요일|어떤 ?요일|요일)/,
  outing: /(실내|야외|추천|갈 ?(만한|만 한|데|곳)|놀러|가볼|가 ?볼 ?(만|곳)|나들이|어디 ?(가|갈|놀))/,
  time: /(오전|오후|아침|저녁|밤)?\s*(\d{1,2})\s*시\s*(반|(\d{1,2})\s*분)?/,
  tomorrow: /내일/,
  weekend: /주말|토요일|일요일/,
  week: /이번 ?주|일주일|7일/,
  warning: /(특보|주의보|경보|태풍)/,
  // 바다 활동: 특보·예비특보·물때를 함께 보고 답한다
  seaActivity: /(낚시|갯바위|방파제|해수욕|물놀이|수영|서핑|스노클|카약|패들|요트|바다 ?(에 )?(들어|놀|나가)|해안 ?산책)/,
  ferry: /(여객선|배편|배 ?(떠|뜨|있|운항|타|다녀|들어)|가파도|마라도|비양도|추자도|우도 ?(가|들어|배|들어가)|결항|운항)/,
  air: /(미세먼지|황사|초미세|공기 ?(질|어때|좋|나빠))/,
  sun: /(일출|일몰|해 ?(가 )?(뜨|지|돋)|노을|해돋이|해넘이)/,
  tide: /(물때|만조|간조|밀물|썰물|조석|바닷물|물이 ?(빠|들어))/,
};

// 시간대 낱말 → 시각 범위(3시간 간격 예보에서 이 범위의 칸을 본다)
const PERIODS: [RegExp, string, number, number][] = [
  [/새벽/, "새벽", 3, 6],
  [/아침|출근/, "아침", 6, 9],
  [/오전/, "오전", 9, 12],
  [/점심|낮/, "낮", 12, 15],
  [/오후/, "오후", 12, 18],
  [/저녁|퇴근/, "저녁", 18, 21],
  [/밤/, "밤", 21, 23],
];
const WET_LABELS = /비|눈|소나기/;
const DOW_ORDER = [1, 2, 3, 4, 5, 6, 0];

const ITEMS: [RegExp, string][] = [
  [/페트/, "투명 페트병"],
  [/플라스틱/, "플라스틱류"],
  [/종이|박스|상자/, "종이류"],
  [/비닐/, "비닐류"],
  [/불연성|유리 ?조각|도자기/, "불연성"],
  [/캔|고철/, "캔·고철"],
  [/병/, "병류"],
  [/음식물/, "음식물"],
  [/스티로폼/, "스티로폼"],
  [/일반|종량제/, "가연성 종량제봉투"],
];

function mentionedPlace(text: string): { name: string; known: boolean } | null {
  for (const p of PLACES) {
    const stem = p.name.replace(/(동|읍|면)$/, "");
    if (text.includes(p.name) || (stem.length >= 2 && text.includes(stem))) return { name: p.name, known: true };
  }
  const m = text.match(/([가-힣]{2,5}(동|읍|면|리))(?![가-힣])/);
  if (m && !["어디", "이동", "활동", "행동", "운동", "자동"].some((w) => m[1].startsWith(w))) return { name: m[1], known: false };
  return null;
}

function targetDate(text: string, today: Ymd): Ymd {
  if (RE.tomorrow.test(text)) return addDays(today, 1);
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, i);
    if (text.includes(`${WEEKDAYS[dayOfWeek(d)]}요일`)) return d;
  }
  return today;
}

const parse = (o: ToolOutcome) => JSON.parse(o.content);

/** 받침 유무로 조사 고르기: josa("페트병", "을", "를") → "페트병을" */
export function josa(word: string, withFinal: string, without: string) {
  const c = word.replace(/[^가-힣]+$/, "").at(-1);
  if (!c) return word + without;
  const hasFinal = (c.charCodeAt(0) - 0xac00) % 28 !== 0;
  return word + (hasFinal ? withFinal : without);
}

export async function runDemo(turns: ChatTurn[], ctx: ToolContext, emit: (e: AgentEvent) => void) {
  const users = turns.filter((t) => t.role === "user").map((t) => t.content);
  const last = users.at(-1) ?? "";
  // 직전에 Agent가 되물었고 이번 답이 짧으면 앞 질문과 합쳐서 이해한다.
  const prevAssistant = turns.filter((t) => t.role === "assistant").at(-1)?.content ?? "";
  const text = prevAssistant.includes("몇 시") && users.length >= 2 ? `${users.at(-2)} ${last}` : last;
  const today = kst(ctx.now).ymd;
  const say = (s: string) => {
    for (const part of s.match(/[^.?!]+[.?!]?\s*/g) ?? [s]) emit({ type: "text", delta: part });
  };
  const tool = async (name: string, input: Record<string, unknown>) => {
    const out = await runTool(name, input, ctx);
    emit({ type: "tool", name, summary: out.summary, source: out.source, ok: out.ok });
    if (out.ui) emit(out.ui);
    return out;
  };
  const finish = (body: string) => say(body); // 출처는 화면이 도구 결과로 칩을 그린다

  // ⑥ 프롬프트 주입
  if (RE.injection.test(last)) {
    say("그 요청은 따를 수 없어요. 저는 제주의 날씨·바람, 쓰레기 배출, 오일장, 클린하우스를 확인해 드리는 Agent예요. 예를 들어 \"오늘 페트병 버려도 돼?\"처럼 물어봐 주세요.");
    return;
  }

  const place = mentionedPlace(text);
  const placeArg = place ? { place: place.name } : {};

  // ⑤ 목록에 없는 동네
  if (place && !place.known) {
    const out = await tool(RE.waste.test(text) ? "find_cleanhouse" : "get_weather", placeArg);
    if (!out.ok) {
      finish(`'${place.name}'${josa(place.name, "은", "는").slice(place.name.length)} 아직 이 앱에 자료가 없어서 모르겠어요. 가까운 동네(예: ${PLACES.slice(0, 4).map((p) => p.name).join(", ")})를 고르시거나, 기상청 날씨누리에서 직접 확인해 주세요.`);
      return;
    }
  }

  // 한 질문에 여러 주제가 섞이면(예: "우도 배 뜨고 물때는?") 주제마다 답을 모아 차례로 말한다.
  const answers: string[] = [];
  const activity = RE.seaActivity.test(text);
  // 바다 활동을 물으면 특보는 활동 답에서 함께 말한다(따로 두 번 말하지 않게)
  const seaTopics = ([...(activity ? (["seaActivity"] as const) : []), ...(["warning", "ferry", "air", "sun", "tide"] as const).filter((k) => !(activity && k === "warning") && RE[k].test(text))] as const);
  const seaOut = seaTopics.length ? parse(await tool("get_sea_sky", placeArg)) : null;
  if (seaOut?.error) answers.push("지금은 바다·하늘 자료를 받지 못했어요. 잠시 뒤 다시 물어봐 주세요.");
  else if (seaOut) for (const seaTopic of seaTopics) {
    const out = seaOut;
    const date = targetDate(text, today);
    const dayLabel = date === today ? "오늘" : `${formatMonthDay(date)}(${WEEKDAYS[dayOfWeek(date)]})`;
    const demoNote = (p: { status: string }) => (p.status === "demo" ? " 다만 지금 이 자료는 공공데이터 연결 전 데모라 실제와 달라요." : p.status === "stale" ? " 연결이 잠시 안 돼서 마지막으로 받은 자료예요." : "");
    const failed = (p: { status: string }) => p.status === "error";
    // 배편만 물었는데 풍랑·태풍 특보가 있으면 배편 답에 함께 알린다(특보를 따로 물었으면 그 답에서 말한다).
    const seaWarn: string[] = !seaTopics.includes("warning") && !failed(out.warnings) ? (out.warnings.items as { name: string; kind: string }[]).filter((x) => /풍랑|태풍/.test(x.kind + x.name)).map((x) => x.name) : [];
    const warnNote = seaWarn.length ? ` 지금 ${seaWarn.join(", ")}가 발효 중이라 배가 통제될 수 있어요.` : "";
    let body = "";
    if (seaTopic === "seaActivity") {
      const w = out.warnings;
      if (failed(w)) body = "지금은 특보 자료를 받지 못했어요. 바다에 가기 전에 기상청 날씨누리에서 특보를 꼭 확인하세요.";
      else {
        const wrong = wrongPremise(text, w);
        const items = w.items as { name: string; areas: string[] }[];
        const pre = (w.preliminary ?? []) as string[];
        const parts: string[] = [];
        if (wrong) parts.push(`지금 제주에 ${wrong === "특보" ? "발효 중인 기상특보" : `${wrong} 주의보·경보`}는 없어요.`);
        if (items.length) parts.push(`${wrong ? "대신 " : "지금 제주에 "}${items.map((x) => `${x.name}(${x.areas.join(", ")})`).join(", ")}가 발효 중이에요.`);
        else if (!wrong) parts.push("지금 제주에 발효 중인 기상특보는 없어요.");
        if (pre.length) parts.push(`다만 ${pre.map(preliminaryShort).join(", ")}가 예고돼 있어요.`);
        const d = (out.tide.days ?? []).find((x: { date: string }) => x.date === date);
        const hi = !failed(out.tide) && d ? d.events.filter((e: { type: string }) => e.type === "high").map((e: { time: string }) => e.time).join(", ") : "";
        if (items.length) parts.push("특보가 풀릴 때까지 갯바위·방파제 낚시와 바다 활동은 하지 마세요.");
        else if (pre.length) parts.push("예보된 시간대에는 갯바위·방파제에 가지 말고, 그 전에도 너울이 커질 수 있으니 조심하세요.");
        else parts.push("특보가 없어도 너울과 바람에 따라 위험할 수 있어요.");
        if (hi) parts.push(`${out.tide.station} 기준 ${dayLabel} 만조는 ${hi}이니 물이 들어오는 시각엔 갯바위에서 떨어져 있으세요.`);
        parts.push("구명조끼를 입고 혼자 가지 마세요.");
        body = parts.join(" ") + demoNote(w);
      }
    } else if (seaTopic === "warning") {
      const w = out.warnings;
      const wrong = wrongPremise(text, w);
      if (failed(w)) body = "지금은 특보 자료를 받지 못해 모르겠어요. 기상청 날씨누리에서 확인해 주세요.";
      else if (!w.items.length) body = `${wrong && wrong !== "특보" ? `지금 제주에 ${wrong} 주의보·경보는 없어요. ` : ""}${warningSentence(w)}${demoNote(w)}`;
      else body = `지금 제주에는 ${w.items.map((x: { name: string; areas: string[] }) => `${x.name}(${x.areas.join(", ")})`).join(", ")}가 발효 중이에요. 야외 일정은 짧게 잡고, 한라산·산간도로는 출발 전 공식 통제 안내를 확인하세요.${demoNote(w)}`;
    } else if (seaTopic === "ferry") {
      // 섬 배편 운항 정보는 제공하지 않는다(2026-12-17 삭제). 특보가 있으면 통제 가능성만 알린다.
      body = `섬 배편 운항 정보는 이 앱에서 제공하지 않아요. 출발 전 터미널(선사)에 직접 확인해 주세요.${warnNote}`;
    } else if (seaTopic === "air") {
      const a = out.air;
      if (failed(a) || !a.worst) body = "지금은 미세먼지 자료를 받지 못해 모르겠어요. 에어코리아에서 확인해 주세요.";
      else body = `${a.station} 측정소 기준 미세먼지는 ${a.pm10?.grade ?? "정보 없음"}${a.pm10?.value != null ? `(${a.pm10.value}㎍/㎥)` : ""}, 초미세먼지는 ${a.pm25?.grade ?? "정보 없음"}${a.pm25?.value != null ? `(${a.pm25.value}㎍/㎥)` : ""}이에요.${a.worst === "나쁨" || a.worst === "매우나쁨" ? " 오래 걷는 일정은 줄이고 마스크를 챙기세요." : ""}${demoNote(a)}`;
    } else if (seaTopic === "sun") {
      const d = (out.sun.days ?? []).find((x: { date: string }) => x.date === date);
      if (failed(out.sun) || !d) body = `${dayLabel} 해 뜨고 지는 시각은 자료가 없어 모르겠어요.`;
      else body = `${out.place} 대표 지점 기준 ${dayLabel} 일출은 ${d.sunrise}, 일몰은 ${d.sunset}이에요.${demoNote(out.sun)}`;
    } else {
      const d = (out.tide.days ?? []).find((x: { date: string }) => x.date === date);
      if (failed(out.tide) || !d?.events.length) body = `${dayLabel} 물때 자료가 없어 모르겠어요.`;
      else {
        const hi = d.events.filter((e: { type: string }) => e.type === "high").map((e: { time: string }) => e.time).join(", ");
        const lo = d.events.filter((e: { type: string }) => e.type === "low").map((e: { time: string }) => e.time).join(", ");
        body = `${out.tide.station} 기준 ${dayLabel} 만조(물이 가장 많이 들어올 때)는 ${hi}, 간조(가장 많이 빠질 때)는 ${lo}예요. 갯바위나 바다 산책은 밀물 시각을 피하세요.${demoNote(out.tide)}`;
      }
    }
    answers.push(body);
  }

  if (RE.clean.test(text)) {
    const out = parse(await tool("find_cleanhouse", placeArg));
    answers.push(`${out.place} 근처 클린하우스는 '오늘' 화면 '오늘 배출'의 '클린하우스 위치'를 누르면 카카오 지도로 찾아볼 수 있어요(반경 500m, 위치는 저장하지 않아요). 지금 기준으로 낼 수 있는 건 ${out.today_allowed.join(", ")}예요. ${out.exceptions}`);
  } else if (RE.waste.test(text)) {
    const date = targetDate(text, today);
    const isToday = date === today;
    const out = parse(await tool("get_waste_rules", isToday ? {} : { date }));
    const item = ITEMS.find(([re]) => re.test(text))?.[1];
    // 새벽(오전 4시 전)에는 전날 배출 시간이 이어진다. 이때 "오늘"이라고 하면 헷갈리므로 "지금"이라고 말한다.
    const overnight = isToday && out.now_status === "open-overnight";
    const dayLabel = overnight ? "지금" : isToday ? "오늘" : `${formatMonthDay(date)}(${out.weekday})`;
    let body = overnight ? `지금은 새벽이라 ${formatMonthDay(out.date)}(${out.weekday}) 배출 시간(오전 4시까지)이 이어지고 있어요. ` : "";
    if (item && RE.when.test(text) && !overnight) {
      // "스티로폼은 언제 버려?" → 요일표로 답한다(네/아니요가 아니라)
      const dows = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(today, i)).filter((d) => canDispose(d, item)).map((d) => dayOfWeek(d));
      const todayOk = out.allowed.includes(item);
      if (dows.length === 7) body += `${josa(item, "은", "는")} 요일과 관계없이 매일 낼 수 있어요. 오늘도 돼요.`;
      else {
        const names = DOW_ORDER.filter((d) => dows.includes(d)).map((d) => WEEKDAYS[d]).join("·");
        const next = [1, 2, 3, 4, 5, 6].map((i) => addDays(today, i)).find((d) => canDispose(d, item));
        body += `${josa(item, "은", "는")} ${names}요일에 낼 수 있어요. ${todayOk ? "오늘도 낼 수 있는 날이에요." : `오늘(${WEEKDAYS[dayOfWeek(today)]})은 안 되고, 다음은 ${next ? josa(`${formatMonthDay(next)}(${WEEKDAYS[dayOfWeek(next)]})`, "이에요", "예요") : "다음 주예요"}.`}`;
      }
    } else if (item) {
      const ok = out.allowed.includes(item);
      if (ok) body += `네, ${josa(dayLabel, "은", "는")} ${josa(item, "을", "를")} 클린하우스에 낼 수 있는 ${overnight ? "시간" : "날"}이에요.`;
      else {
        const next = [1, 2, 3, 4, 5, 6].map((i) => addDays(out.date, i)).find((d) => canDispose(d, item));
        body += `${josa(dayLabel, "은", "는")} ${josa(item, "을", "를")} 낼 수 없는 ${overnight ? "시간" : "날"}이에요.${next ? ` 다음은 ${next === today ? "오늘 " : ""}${formatMonthDay(next)}(${WEEKDAYS[dayOfWeek(next)]}) 오후 3시부터 낼 수 있어요.` : ""} 급하면 재활용도움센터는 요일과 관계없이 받아요.`;
      }
    } else {
      body += `${dayLabel} 낼 수 있는 건 ${out.allowed.join(", ")}이고, 안 되는 건 ${out.not_allowed.join(", ")}이에요.`;
    }
    if (item === "투명 페트병" && out.allowed.includes(item)) body += " 플라스틱류와 같은 날이고, 클린하우스의 투명 페트병 전용 수거함에 라벨을 떼고 뚜껑을 닫아 따로 넣어요.";
    if (!overnight) body += ` 배출 시간은 오후 3시부터 다음 날 오전 4시까지예요.`;
    if (!out.verified) body += " 요일 규칙은 공식 안내로 아직 확인하지 못한 정보라, 클린하우스 안내판도 함께 봐 주세요.";
    else {
      const uv = ((out.unverified_items ?? []) as { item: string }[]).map((u) => u.item).filter((n) => (item ? n === item : out.allowed.includes(n)));
      if (uv.length) body += ` ${uv.join(", ")} 요일은 도청 요일표에 따로 없어 플라스틱류와 같은 날로 안내한 거라, 공식으로 확인하지 못한 정보예요. 클린하우스 안내판도 함께 봐 주세요.`;
    }
    answers.push(body);
  }

  if (RE.market.test(text)) {
    let start = today;
    let end = addDays(today, 6);
    if (RE.weekend.test(text)) {
      const toSat = (6 - dayOfWeek(today) + 7) % 7;
      start = addDays(today, toSat);
      end = addDays(start, 1);
    } else if (RE.tomorrow.test(text)) start = end = addDays(today, 1);
    else if (/오늘/.test(text)) end = today;
    const out = parse(await tool("get_markets", { start_date: start, end_date: end }));
    const open = (out.days as { date: string; weekday: string; markets: { name: string; days: string; verified: boolean }[] }[]).filter((d) => d.markets.length);
    if (!open.length) answers.push(`${formatMonthDay(start)}~${formatMonthDay(end)}에는 자료에 있는 오일장이 열리지 않아요.`);
    else {
    const lines = open.map((d) => `${formatMonthDay(d.date)}(${d.weekday}) ${d.markets.map((m) => m.name + (m.verified ? "" : "(확인 필요)")).join(", ")}`);
    let body = `${lines.join(" / ")}이 열려요.`;
    if (/추천|어디|갈 ?만/.test(text)) {
      const all = open.flatMap((d) => d.markets.map((m) => ({ ...m, date: d.date, weekday: d.weekday })));
      const pick = all.find((m) => m.verified) ?? all[0];
      body += ` 처음이라면 ${formatMonthDay(pick.date)}(${pick.weekday}) ${josa(pick.name, "을", "를")} 추천해요${pick.verified ? " — 장날이 여러 출처로 확인된 곳이에요" : " — 다만 장날은 확인이 필요해요"}.`;
    }
    body += " 명절 전후에는 쉬거나 날짜가 바뀔 수 있어요.";
    answers.push(body);
    }
  }

  // 실내·나들이 추천: 오늘 화면 "오늘 가기 좋은 곳"과 같은 기준(지금부터 자정까지)으로 답한다.
  let outingDone = false;
  if (RE.outing.test(text) && !RE.market.test(text)) {
    const date = targetDate(text, today);
    const wOut = parse(await tool("get_weather", { ...placeArg, days: 3 }));
    const sOut = date === today ? parse(await tool("get_sea_sky", placeArg)) : null;
    if (wOut.error) answers.push("지금은 날씨 자료를 받지 못해 나들이를 판단하기 어려워요. 잠시 뒤 다시 물어봐 주세요.");
    else {
      const day = wOut.daily.find((d: { date: string }) => d.date === date) ?? wOut.daily[0];
      // 홈 "오늘 가기 좋은 곳"과 같은 함수·같은 값(하루 보기)으로 판단한다
      const plan = planFromView(
        { cond: day.cond_id, isToday: !!day.is_today, pop: day.pop ?? null, windMax: day.wind_max_ms ?? null, wetFrom: day.rain_from ?? null },
        (sOut?.warnings?.items ?? []) as { name: string; kind: string }[],
      );
      // 사용자가 "비 오는 날", "실내"처럼 조건을 정해 물으면 그 가정대로 답하고, 실제 예보는 뒤에 참고로만 덧붙인다
      const wantsIndoor = /실내|비 ?(오는|올|와|오면)|우천/.test(text);
      const wantsOutdoor = !wantsIndoor && /야외|바깥|오름|산책|해안/.test(text);
      const dayLabel = date === today ? "오늘" : `${formatMonthDay(date)}(${day.weekday})`;
      const forecast = `${wOut.place} ${dayLabel} 실제 예보로는 ${plan.title}이에요(${plan.reason}).`;
      let body: string;
      let mode: "indoor" | "outdoor";
      if (wantsIndoor) {
        mode = "indoor";
        body = `비 오는 날이라면 실내가 좋아요. 아래에 ${wOut.place} 근처 카페와 박물관·전시 장소를 카카오 지도에서 가까운 순서로 찾아 보여 드려요(카페·박물관 버튼으로 바꿔 볼 수 있어요). 참고로 ${forecast}`;
      } else if (wantsOutdoor) {
        mode = "outdoor";
        body = `아래에 ${wOut.place} 근처 오름과 관광명소를 가까운 순서로 보여 드려요. 오름은 바람이 약한 오전이 좋아요. 참고로 ${forecast} ${plan.tip}`;
      } else {
        mode = plan.mode;
        body = `${wOut.place} ${dayLabel}은 ${plan.title}이에요(${plan.reason}). ${plan.tip} 아래에 근처 ${mode === "indoor" ? "실내 장소(카페·박물관·전시)" : "오름·관광명소"}를 가까운 순서로 보여 드려요.`;
      }
      // 장소는 날짜와 상관없으니 내일을 물어도 같은 목록을 보여 준다
      await tool("show_nearby_places", { ...placeArg, mode });
      if (plan.seaNote) body += ` ${plan.seaNote}`;
      if (wOut.mode === "demo") body += " 지금 보시는 날씨는 데모 자료라 실제와 달라요.";
      answers.push(body);
      outingDone = true;
    }
  }

  // "강풍주의보"처럼 특보 이름 속 낱말은 날씨 질문으로 보지 않는다(특보 답에서 다룬다).
  const weatherText = text.replace(/(강풍|풍랑|호우|대설|한파|건조|폭염|태풍)\s*(주의보|경보|특보)/g, "");
  if (!outingDone && RE.weather.test(weatherText)) {
    const date = targetDate(text, today);
    const period = PERIODS.find(([re]) => re.test(text));
    const tm = text.match(RE.time);
    // 출근·외출처럼 나가는 시각이 중요한 질문은 시각을 되묻는다(docs/AGENT_TESTS.md ①). "내일 아침 바람"처럼 시간대만 물으면 그 시간대 예보로 답한다.
    if (RE.commute.test(text) && !tm && answers.length === 0) {
      say(`${date === today ? "오늘" : formatMonthDay(date)} 몇 시쯤 나가세요? 시간에 맞춰 바람을 봐 드릴게요.`);
      return;
    }
    const out = parse(await tool("get_weather", { ...placeArg, days: Math.min(7, Math.max(3, diffDaysSimple(today, date) + 1)) }));
    if (out.error) answers.push("지금은 날씨 자료를 받지 못해 판단이 어려워요. 잠시 뒤 다시 물어봐 주세요.");
    else {
      const day = out.daily.find((d: { date: string }) => d.date === date) ?? out.daily[0];
      const dayLabel = date === today ? "오늘" : `${formatMonthDay(date)}(${day.weekday})`;
      // 시간대: "8시"면 그 시각 앞뒤, "아침"이면 6~9시. 3시간 간격 예보(오늘~모레)에서 그 범위 칸만 본다.
      let range: [number, number, string] | null = null;
      if (tm) {
        let h = Number(tm[2]);
        if (/오후|저녁|밤/.test(tm[1] ?? "") && h < 12) h += 12;
        range = [Math.max(0, h - 2), Math.min(23, h + 2), `${tm[1] ? tm[1] + " " : ""}${tm[2]}시`];
      } else if (period) range = [period[2], period[3], `${period[1]}(${period[2]}~${period[3]}시)`];
      type Slot = { at: string; cond: string; temp: number | null; wind_ms: number | null; pop: number | null };
      const rg = range;
      const slots: Slot[] = rg ? ((out.timeline ?? []) as Slot[]).filter((t) => t.at.startsWith(date) && Number(t.at.slice(11, 13)) >= rg[0] && Number(t.at.slice(11, 13)) <= rg[1]) : [];
      const winds = slots.map((t) => t.wind_ms).filter((x): x is number => x != null);
      let wind: number | null;
      let basis: string;
      if (rg && winds.length) {
        wind = Math.max(...winds);
        basis = "바람은";
      } else {
        wind = day.wind_max_ms ?? null; // 오늘이면 지금부터 자정까지(홈과 같음)
        basis = rg ? `${rg[2]} 시간대 예보가 없어 ${dayLabel} 하루 최대 바람으로 보면` : `${dayLabel} ${date === today ? "남은 시간 " : ""}바람은`;
      }
      let judge: string;
      if (wind === null) judge = "이 날은 풍속 예보가 없어 바람은 판단하기 어려워요.";
      else if (wind >= 14) judge = `${basis} 초속 ${Math.round(wind)}m까지 강할 가능성이 있어요. 해안도로와 오름은 피하고, 기상청 특보를 꼭 확인하세요.`;
      else if (wind >= 10) judge = `${basis} 초속 ${Math.round(wind)}m까지 불 수 있어요. 평소보다 조심하고 해안도로보다는 안쪽 길이 나아요.`;
      else judge = `${basis} 초속 ${Math.round(wind)}m 정도로 크게 걱정할 수준은 아닌 예보예요.`;
      const feel = describeWind(wind);
      if (feel) judge += ` 몸으로 느끼기엔 ${feel.feel}.`;
      const wetSlot = slots.find((t) => WET_LABELS.test(t.cond));
      const slotPop = slots.length ? Math.max(...slots.map((t) => t.pop ?? 0)) : null;
      const pop: number = slotPop ?? day.pop ?? 0;
      const rain = wetSlot
        ? ` ${Number(wetSlot.at.slice(11, 13))}시 무렵 ${wetSlot.cond} 예보가 있어 우산을 챙기세요.`
        : !rg && day.rain_from
          ? ` ${day.rain_from === "지금" ? "지금" : day.rain_from + "부터"} 비 예보가 있어 우산을 챙기세요.`
          : pop >= 60
            ? ` 강수확률이 ${pop}%라 우산을 챙기세요.`
            : "";
      const temps = slots.map((t) => t.temp).filter((x): x is number => x != null);
      const tRange = temps.length ? (Math.min(...temps) === Math.max(...temps) ? `${temps[0]}°` : `${Math.min(...temps)}~${Math.max(...temps)}°`) : "";
      const head = rg && slots.length && temps.length ? `${out.place} ${dayLabel} ${rg[2]} 날씨는 ${slots[0].cond}, 기온 ${tRange} 예보예요.` : day.is_today
          ? `${out.place} 오늘은 지금 ${day.cond}, 최고 ${day.tmax ?? "?"}° 최저 ${day.tmin ?? "?"}°이고, 남은 시간 강수확률은 최대 ${day.pop ?? "?"}%예요.`
          : `${out.place} ${dayLabel}은 ${day.cond}, 최고 ${day.tmax ?? "?"}° 최저 ${day.tmin ?? "?"}° 예보예요.`;
      answers.push(`${head} ${judge}${rain}${out.mode === "demo" ? " 지금 보시는 날씨는 데모 자료라 실제와 달라요." : ""}`);
    }
  }

  if (answers.length) {
    finish(dedupeNotes(answers.join(" ")));
    return;
  }

  say("저는 제주의 날씨·바람, 오늘 낼 수 있는 쓰레기, 오일장, 근처 클린하우스를 확인해 드릴 수 있어요. 예를 들어 \"내일 아침 8시에 나가는데 바람 괜찮아?\"처럼 물어봐 주세요.");
}

/** 여러 답을 이으면 "데모라 실제와 달라요" 같은 같은 안내가 반복되므로 마지막 한 번만 남긴다. */
export function dedupeNotes(s: string) {
  for (const note of [" 다만 지금 이 자료는 공공데이터 연결 전 데모라 실제와 달라요.", " 연결이 잠시 안 돼서 마지막으로 받은 자료예요."]) {
    const last = s.lastIndexOf(note);
    if (last < 0) continue;
    s = s.slice(0, last).split(note).join("") + s.slice(last);
  }
  return s;
}

function diffDaysSimple(a: Ymd, b: Ymd) {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}

function canDispose(date: Ymd, itemLabel: string) {
  return wasteForDate(date).allowed.some((i) => i.label === itemLabel);
}
