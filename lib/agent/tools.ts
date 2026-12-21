// Agent 도구: 실제 데이터(날씨 서비스, data/*.json)를 그대로 쓴다. 서버 전용.
import { preliminaryShort } from "../sea/warnText";
import { z } from "zod";
import { addDays, diffDays, formatMonthDay, kst, range, WEEKDAYS, dayOfWeek, type Ymd, toValidYmd } from "../date";
import { wasteForDate, disposalNow, itemDays, wasteData, type Region } from "../waste";
import { marketsOn, daysLabel, marketData } from "../markets";
import { PLACES, placeById, type Place } from "../locations";
import { getWeather } from "../weather/service";
import { COND_LABEL } from "../weather/types";
import { describeWind, fmtWind, windText } from "../wind";
import { dayViews, rainPeriods } from "../weather/dayView";
import { getSea } from "../sea/service";
import type { Part } from "../sea/types";
import { getEvents } from "../events/service";
import { formatRange } from "../date";

export interface ToolOutcome {
  /** "확인한 정보" 박스에 보일 한 줄 */
  summary: string;
  /** 출처 칩 */
  source: string;
  ok: boolean;
  /** 모델에 돌려줄 자료(JSON 문자열) */
  content: string;
  /** 화면에 따로 보여 줄 것(근처 장소 목록) */
  ui?: { type: "spots"; placeId: string; mode: "indoor" | "outdoor" };
}

export interface ToolContext {
  now: Date;
  defaultPlace: Place;
}

const ymd = z.string().refine((v) => toValidYmd(v) !== null, "달력에 없는 날짜예요(YYYY-MM-DD)");

export const ToolInputs = {
  get_weather: z.object({ place: z.string().max(20).optional(), days: z.number().int().min(1).max(7).optional() }),
  get_waste_rules: z.object({ date: ymd.optional(), region: z.enum(["jeju-si", "seogwipo-si"]).optional() }),
  get_markets: z.object({ start_date: ymd.optional(), end_date: ymd.optional(), market: z.string().max(20).optional() }),
  find_cleanhouse: z.object({ place: z.string().max(20).optional() }),
  get_sea_sky: z.object({ place: z.string().max(20).optional() }),
  show_nearby_places: z.object({ mode: z.enum(["indoor", "outdoor"]), place: z.string().max(20).optional() }),
  get_events: z.object({ start_date: ymd.optional(), end_date: ymd.optional(), keyword: z.string().max(20).optional() }),
} as const;

export type ToolName = keyof typeof ToolInputs;

export const TOOL_DEFS = [
  {
    name: "get_events",
    description: "제주 축제·행사·공연·전시 목록(오늘부터 30일 안에 열리거나 진행 중인 것)을 날짜 범위로 돌려준다. 제목·기간·주소·출처 포함. keyword로 제목·주소를 거를 수 있다.",
    input_schema: {
      type: "object" as const,
      properties: {
        start_date: { type: "string", description: "YYYY-MM-DD, 비우면 오늘" },
        end_date: { type: "string", description: "YYYY-MM-DD, 비우면 start_date+6일(최대 30일 뒤까지)" },
        keyword: { type: "string", description: "제목·주소에 들어간 말(예: 불꽃, 서귀포). 비우면 전체" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_weather",
    description:
      "기상청 예보로 제주 동네의 지금 날씨, 오늘 시간대별(지금+3시간 간격 4칸) 기온·풍속, 7일 요약(최고·최저·최대풍속·강수확률)을 돌려준다. 중기예보로 채운 날(보통 4~5일째부터)은 풍속이 없다(wind_note 참고). place를 비우면 사용자가 고른 동네.",
    input_schema: {
      type: "object" as const,
      properties: {
        place: { type: "string", description: `동네 이름. 가능: ${PLACES.map((p) => p.name).join(", ")}` },
        days: { type: "integer", minimum: 1, maximum: 7, description: "요약할 날 수(오늘 포함)" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_waste_rules",
    description: "제주 클린하우스 요일별 배출 규칙으로 그 날짜에 낼 수 있는 품목과 안 되는 품목, 품목별 배출 요일표(item_days), 배출 시간, 확인 여부를 돌려준다. date를 비우면 지금 배출 기준일.",
    input_schema: {
      type: "object" as const,
      properties: {
        date: { type: "string", description: "YYYY-MM-DD (KST)" },
        region: { type: "string", enum: ["jeju-si", "seogwipo-si"] },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_markets",
    description: "제주 오일장 장날(끝자리 규칙)을 날짜 범위로 돌려준다. 최대 14일. 각 시장의 확인 여부(verified)와 출처 포함.",
    input_schema: {
      type: "object" as const,
      properties: {
        start_date: { type: "string", description: "YYYY-MM-DD, 비우면 오늘" },
        end_date: { type: "string", description: "YYYY-MM-DD, 비우면 start_date+6일" },
        market: { type: "string", description: "시장 이름 일부(예: 한림). 비우면 전체" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "find_cleanhouse",
    description: "동네 근처 클린하우스 찾기. 위치 정보는 카카오 지도 정책상 서버에서 검색·저장하지 않으므로, 클린하우스 위치 화면 안내와 오늘 배출 가능 품목을 돌려준다.",
    input_schema: {
      type: "object" as const,
      properties: { place: { type: "string", description: "동네 이름" } },
      additionalProperties: false,
    },
  },
  {
    name: "get_sea_sky",
    description:
      "제주의 바다·하늘 자료를 돌려준다: 지금 발효 중인 기상특보와 다가오는 예비특보(강풍·풍랑·호우·대설·태풍·황사 등, 기상청, warning_summary에 한 문장으로), 가까운 측정소 미세먼지·초미세먼지 등급(에어코리아), 7일 일출·일몰(천문연구원), 7일 만조·간조(국립해양조사원). 자료마다 status(live/demo/stale/error)와 출처가 있다. demo면 실제가 아니라고 밝힐 것. 섬 배편 운항 정보는 없다.",
    input_schema: {
      type: "object" as const,
      properties: { place: { type: "string", description: "동네 이름. 비우면 사용자가 고른 동네" } },
      additionalProperties: false,
    },
  },
  {
    name: "show_nearby_places",
    description:
      "답 아래에 사용자가 고른 동네 근처의 실제 장소 목록을 보여 준다. indoor는 카페·박물관·전시, outdoor는 오름·관광명소. 장소는 화면이 카카오 지도에서 실시간으로 찾아 거리순으로 보여 주며 서버는 이름을 모른다. 그러니 답에서 특정 장소 이름을 지어내지 말고 '아래 목록'을 가리킬 것. 실내·야외 장소 추천을 물으면 부른다.",
    input_schema: {
      type: "object" as const,
      properties: {
        mode: { type: "string", enum: ["indoor", "outdoor"], description: "indoor 실내, outdoor 야외" },
        place: { type: "string", description: "동네 이름. 비우면 사용자가 고른 동네" },
      },
      required: ["mode"],
      additionalProperties: false,
    },
  },
];


const partMeta = <T,>(p: Part<T>) => ({ status: p.status, fetched_at: p.fetchedAt, verified: p.verified, source: p.source.name, notice: p.notice });

function findPlace(name: string | undefined, ctx: ToolContext): Place | null {
  if (!name) return ctx.defaultPlace;
  const n = name.replace(/\s/g, "");
  return placeById(n) ?? PLACES.find((p) => p.name === n || p.name.startsWith(n) || n.startsWith(p.name.replace(/(동|읍|면)$/, ""))) ?? null;
}

function unknownPlace(name: string): ToolOutcome {
  return {
    ok: false,
    summary: `'${name}' 동네 자료 없음`,
    source: "제주하루 동네 목록",
    content: JSON.stringify({ error: "UNKNOWN_PLACE", message: `'${name}'은(는) 이 앱의 동네 목록에 없어요.`, available: PLACES.map((p) => p.name) }),
  };
}

export async function runTool(name: string, rawInput: unknown, ctx: ToolContext): Promise<ToolOutcome> {
  if (!(name in ToolInputs)) {
    return { ok: false, summary: `알 수 없는 도구 ${name}`, source: "", content: JSON.stringify({ error: "UNKNOWN_TOOL" }) };
  }
  const parsed = ToolInputs[name as ToolName].safeParse(rawInput ?? {});
  if (!parsed.success) {
    return { ok: false, summary: "도구 입력 오류", source: "", content: JSON.stringify({ error: "INVALID_INPUT", issues: parsed.error.issues.map((i) => i.message) }) };
  }
  const today = kst(ctx.now).ymd;

  switch (name as ToolName) {
    case "get_weather": {
      const input = parsed.data as z.infer<typeof ToolInputs.get_weather>;
      const place = findPlace(input.place, ctx);
      if (!place) return unknownPlace(input.place!);
      try {
        const w = await getWeather(place, { now: ctx.now });
        const days = input.days ?? 3;
        const src = w.mode === "demo" ? "데모 날씨(실제 아님)" : `기상청 단기예보 · ${w.issued.short?.slice(5).replace("-", "/") ?? ""} 발표`;
        return {
          ok: true,
          summary: `${w.mode === "demo" ? "데모 날씨" : "기상청 예보"} · ${place.name} · 지금 ${w.now.temp ?? "?"}° · ${days}일치 기온·바람`,
          source: src,
          content: JSON.stringify({
            mode: w.mode,
            note: w.mode === "demo" ? "데모 데이터라 실제 날씨가 아님. 답에 반드시 데모라고 밝힐 것." : undefined,
            place: place.name,
            issued: w.issued,
            stale: w.stale ?? false,
            now: { temp: w.now.temp, cond: COND_LABEL[w.now.cond], wind_ms: w.now.wind, wind_text: windText(w.now.wind), wind_feel: describeWind(w.now.wind)?.feel },
            hourly: w.hourly.map((h) => ({ at: h.at, cond: COND_LABEL[h.cond], temp: h.temp, wind_ms: h.wind })),
            // 3시간 간격 예보(오늘~모레): "내일 아침"처럼 시간대를 물으면 이걸로 답한다
            timeline: (w.timeline ?? []).map((t) => ({ at: t.at, cond: COND_LABEL[t.cond], temp: t.temp, wind_ms: t.wind, pop: t.pop })),
            // 비·눈 구간(3시간 예보 기준). 시각은 이 값을 그대로 인용한다("내일 밤부터"처럼 넓히지 않음)
            rain_periods: rainPeriods(w.timeline ?? []),
            rain_note: "rain_periods의 start는 비가 처음 잡힌 예보 시각, last_wet은 마지막으로 비가 잡힌 예보 시각, dry_from은 비 소식이 없는 첫 예보 시각(3시간 간격 예보라 정확한 시작·끝은 그 사이). 비어 있으면 오늘~모레 3시간 예보에 비 소식 없음.",
            rest_of_today: w.rest ? { pop_max: w.rest.pop, wind_max_ms: w.rest.windMax, wind_max_text: windText(w.rest.windMax), wind_max_at: w.rest.windMaxAt ?? null, wind_feel_at_max: describeWind(w.rest.windMax)?.feel, rain_from: w.rest.wetFrom } : undefined,
            // 홈·주간과 같은 "하루 보기": 오늘은 지금 하늘 + 지금부터 자정까지(basis: rest), 내일부터는 하루 요약
            daily: dayViews(w, ctx.now).slice(0, days).map((d) => ({
              date: d.date,
              weekday: WEEKDAYS[dayOfWeek(d.date)],
              is_today: d.isToday,
              basis: d.basis === "rest" ? "지금 하늘, 강수확률·바람은 지금부터 자정까지" : "하루 전체 예보",
              cond: COND_LABEL[d.cond],
              cond_id: d.cond,
              tmax: d.tmax,
              tmin: d.tmin,
              wind_max_ms: d.windMax == null ? null : Number(fmtWind(d.windMax)),
              wind_max_text: windText(d.windMax),
              wind_feel: describeWind(d.windMax)?.feel,
              wind_warning_basis: describeWind(d.windMax)?.impact ?? undefined,
              pop: d.pop,
              rain_from: d.wetFrom,
              source: d.source,
            })),
            wind_note: w.windNote,
          }),
        };
      } catch {
        return { ok: false, summary: "기상청 자료를 받지 못함", source: "기상청", content: JSON.stringify({ error: "WEATHER_UNAVAILABLE" }) };
      }
    }

    case "get_waste_rules": {
      const input = parsed.data as z.infer<typeof ToolInputs.get_waste_rules>;
      const dn = disposalNow(ctx.now);
      const date = input.date ?? dn.date;
      const region: Region = input.region ?? (ctx.defaultPlace.city as Region);
      const w = wasteForDate(date, region);
      if (!w.rule) return { ok: false, summary: `${formatMonthDay(date)} 배출 규칙 없음`, source: "data/waste-rules.json", content: JSON.stringify({ error: "NO_RULE", date }) };
      return {
        ok: true,
        summary: `배출 규칙 · ${formatMonthDay(date)}(${WEEKDAYS[dayOfWeek(date)]}) ${w.allowedChips.filter((c) => !["일반·음식물", "캔·병", "스티로폼"].includes(c)).join("·") || "매일 품목만"} 가능`,
        source: `제주 배출 규칙 · ${!w.rule.verified ? "확인 필요" : w.rule.unverified_items?.length ? "확인됨(일부 품목 확인 필요)" : "확인됨"}`,
        content: JSON.stringify({
          date,
          weekday: WEEKDAYS[dayOfWeek(date)],
          now_status: input.date ? undefined : dn.status,
          allowed: w.allowed.map((i) => i.label),
          not_allowed: w.notAllowed.map((i) => i.label),
          item_days: itemDays(w.rule),
          hours: w.rule.hours,
          exceptions: w.rule.exceptions,
          pending_change: w.rule.pending_change,
          verified: w.rule.verified,
          unverified_items: (w.rule.unverified_items ?? []).map((u) => ({ item: wasteData.items.find((i) => i.id === u.id)?.label ?? u.id, note: u.note })),
          source_name: w.rule.source_name,
          last_verified: w.rule.last_verified,
        }),
      };
    }

    case "get_markets": {
      const input = parsed.data as z.infer<typeof ToolInputs.get_markets>;
      const start = input.start_date ?? today;
      let end = input.end_date ?? addDays(start, 6);
      if (diffDays(end, start) > 13) end = addDays(start, 13);
      if (diffDays(end, start) < 0) end = start;
      const filter = input.market ? marketData.markets.find((m) => m.name.includes(input.market!) || m.filter_label.includes(input.market!)) : null;
      if (input.market && !filter) {
        return { ok: false, summary: `'${input.market}' 시장 자료 없음`, source: "data/markets.json", content: JSON.stringify({ error: "UNKNOWN_MARKET", available: marketData.markets.map((m) => m.name) }) };
      }
      const days = range(start, diffDays(end, start) + 1).map((d: Ymd) => ({
        date: d,
        weekday: WEEKDAYS[dayOfWeek(d)],
        markets: marketsOn(d, undefined, filter?.id).map((o) => ({ name: o.market.name, area: o.market.area, days: daysLabel(o.market), verified: o.market.verified && !o.uncertain, note: o.uncertain ? "31일 장은 확인 필요" : undefined })),
      }));
      const count = days.reduce((n, d) => n + d.markets.length, 0);
      return {
        ok: true,
        summary: `장터 일정 · ${formatMonthDay(start)}~${formatMonthDay(end)} 장 ${count}회${filter ? ` (${filter.name})` : ""}`,
        source: `오일장 장날 자료 · ${days.every((d) => d.markets.every((m) => m.verified)) ? "제주도청 확인" : "일부 확인 필요"}`,
        content: JSON.stringify({ start, end, days, holiday_note: marketData.global_notes.holiday }),
      };
    }

    case "show_nearby_places": {
      const input = parsed.data as z.infer<typeof ToolInputs.show_nearby_places>;
      const place = findPlace(input.place, ctx);
      if (!place) return unknownPlace(input.place!);
      const what = input.mode === "indoor" ? "카페·박물관·전시" : "오름·관광명소";
      return {
        ok: true,
        summary: `근처 ${what} · ${place.name} 기준 카카오 지도 실시간 목록`,
        source: "카카오 지도(실시간, 저장 안 함)",
        content: JSON.stringify({ place: place.name, mode: input.mode, shown: `답 아래에 ${place.name} 근처 ${what} 목록을 거리순으로 보여 줌. 장소 이름은 서버가 모르니 지어내지 말 것.` }),
        ui: { type: "spots", placeId: place.id, mode: input.mode },
      };
    }

    case "find_cleanhouse": {
      const input = parsed.data as z.infer<typeof ToolInputs.find_cleanhouse>;
      const place = findPlace(input.place, ctx);
      if (!place) return unknownPlace(input.place!);
      const w = wasteForDate(disposalNow(ctx.now).date, place.city as Region);
      return {
        ok: true,
        summary: `클린하우스 · ${place.name}는 클린하우스 위치 화면에서 실시간 검색`,
        source: "카카오 지도(클린하우스 위치 화면에서 실시간)",
        content: JSON.stringify({
          place: place.name,
          how: "오늘 화면의 \"오늘 배출\" 카드에서 \"클린하우스 위치\"(/map)를 누르면 카카오 지도에서 반경 500m 클린하우스와 재활용도움센터를 거리순으로 보여 준다. 위치는 저장하지 않는다.",
          today_allowed: w.allowed.map((i) => i.label),
          hours: w.rule?.hours.note,
          exceptions: w.rule?.exceptions,
        }),
      };
    }

    case "get_events": {
      const input = parsed.data as z.infer<typeof ToolInputs.get_events>;
      const start = input.start_date ?? today;
      let end = input.end_date ?? addDays(start, 6);
      if (diffDays(end, start) < 0) end = start;
      try {
        const ev = await getEvents(ctx.now);
        const kw = input.keyword?.replace(/\s/g, "");
        const list = ev.events.filter((e) => e.start <= end && e.end >= start && (!kw || `${e.title}${e.addr ?? ""}`.replace(/\s/g, "").includes(kw)));
        const demo = ev.mode === "demo";
        return {
          ok: true,
          summary: `${demo ? "데모 행사" : "제주 행사"} · ${formatMonthDay(start)}~${formatMonthDay(end)} ${list.length}개${kw ? ` ('${input.keyword}')` : ""}`,
          source: demo
            ? "데모 행사(실제 아님)"
            : [ev.source.name, ...(ev.extra ?? []).filter((x) => x.status === "live" && x.count > 0).map((x) => x.name)].join(" · "),
          content: JSON.stringify({
            mode: ev.mode,
            note: demo ? "데모 자료라 실제 행사가 아님. 답에 반드시 데모라고 밝힐 것." : undefined,
            covered_range: `${ev.from}~${ev.to}`,
            range: `${start}~${end}`,
            verified: ev.verified,
            stale_notice: ev.notice,
            count: list.length,
            events: list.slice(0, 15).map((e) => ({ title: e.title, period: formatRange(e.start, e.end), start: e.start, end: e.end, addr: e.addr, link: e.link })),
            more: list.length > 15 ? list.length - 15 : 0,
            if_empty: "목록이 비면 '등록된 행사가 없다'고만 말하고, 비짓제주(visitjeju.net) 축제·행사 메뉴를 확인하라고 안내. 행사를 지어내지 말 것.",
          }),
        };
      } catch {
        return { ok: false, summary: "제주 행사 자료를 받지 못함", source: "한국관광공사 행사정보", content: JSON.stringify({ error: "EVENTS_UNAVAILABLE" }) };
      }
    }

    case "get_sea_sky": {
      const input = parsed.data as z.infer<typeof ToolInputs.get_sea_sky>;
      const place = findPlace(input.place, ctx);
      if (!place) return unknownPlace(input.place!);
      try {
        const sea = await getSea(place, { now: ctx.now });
        const parts = [sea.warnings, sea.air, sea.sun, sea.tide];
        const demo = parts.some((p) => p.status === "demo");
        const warn = sea.warnings.data?.items ?? [];
        const pre = sea.warnings.data?.preliminary ?? [];
        const wd = sea.warnings.status === "error" ? null : sea.warnings.data;
        return {
          ok: true,
          summary: `바다·하늘 · ${place.name} · 특보 ${warn.length ? warn.map((w) => w.name).join("·") : "없음"}${pre.length ? ` · 예비특보 ${pre.length}건` : ""}${demo ? " · 일부 데모" : ""}`,
          source: demo ? "공공데이터(일부 데모 · 실제 아님)" : "기상청·에어코리아·천문연구원·국립해양조사원",
          content: JSON.stringify({
            place: place.name,
            note: demo ? "status가 demo인 자료는 활용신청 승인 전 데모라 실제가 아님. 답에 반드시 데모라고 밝힐 것." : undefined,
            // 바다·낚시·갯바위·배 질문이면 이 문장(발효 중 + 예비특보)을 답에 꼭 넣는다. 사용자가 말한 특보가 여기 없으면 먼저 바로잡는다.
            warning_summary: wd
              ? {
                  active_now: wd.items.length ? wd.items.map((w) => `${w.name}(${w.areas.join(", ")})`).join(", ") : "없음",
                  upcoming_preliminary: wd.preliminary.length ? wd.preliminary.map(preliminaryShort).join(", ") : "없음",
                  how_to_say: "두 항목을 자기 말로 한 번씩만 말한다(같은 문장을 되풀이하지 않는다). 예: '지금 발효 중인 특보는 없지만, 12월 19일 새벽 풍랑 예비특보가 있어요.'",
                }
              : "특보 자료를 받지 못함(기상청 날씨누리 확인 안내)",
            warnings: { ...partMeta(sea.warnings), items: warn, preliminary: sea.warnings.data?.preliminary, effective_at: sea.warnings.data?.effectiveAt },
            air: { ...partMeta(sea.air), ...sea.air.data },
            sun: { ...partMeta(sea.sun), days: sea.sun.data },
            tide: { ...partMeta(sea.tide), station: sea.tide.data?.station, days: sea.tide.data?.days },
            basis: sea.basisNote,
          }),
        };
      } catch {
        return { ok: false, summary: "바다·하늘 자료를 받지 못함", source: "공공데이터포털", content: JSON.stringify({ error: "SEA_UNAVAILABLE" }) };
      }
    }
  }
}
