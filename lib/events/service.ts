// 제주 행사: 서버에서만 한국관광공사 API(축제·행사)와 한국문화정보원 API(공연·전시)를 함께 부른다.
// 관광공사 자료가 기본이고, 문화정보는 승인 전·오류여도 관광공사 목록만으로 보여 준다(사용자에게 상태 표시).
// 키가 없거나 관광공사 활용신청 승인 전이면 "데모"로 보여 준다.
import conf from "@/data/events-source.json";
import { addDays, kst, type Ymd } from "../date";
import { ApiError } from "../sea/parse";
import { eventItems, mergeEvents, parseEvents } from "./parse";
import { cultureSource, fetchCulture } from "./culture";
import { fetchKopis, kopisSource } from "./kopis";
import { curatedEvents } from "./curated";
import { catalog, enrichEvents, vjSource } from "../photos/visitjeju";
import type { EventsPayload, JejuEvent } from "./types";

const TTL = 60 * 60 * 1000; // 1시간
const STALE_MAX = 24 * 60 * 60 * 1000;
let last: { at: number; day: Ymd; data: EventsPayload } | null = null;
/** 문화정보원 자료의 마지막 성공본(이 출처만 실패하면 이걸 대신 쓴다) */
let lastCulture: { at: number; list: JejuEvent[] } | null = null;
/** KOPIS 공연 자료의 마지막 성공본 */
let lastKopis: { at: number; list: JejuEvent[] } | null = null;

const source = { name: conf.source_name, url: conf.source_url, license: conf.license };
const compact = (d: Ymd) => d.replaceAll("-", "");

/** 데모: 실제 행사가 아님을 이름에 밝힌다(지어낸 행사를 진짜처럼 보이지 않게) */
export function demoEvents(from: Ymd, to: Ymd): JejuEvent[] {
  const mk = (n: number, s: number, len: number): JejuEvent => ({
    id: `demo-${n}`,
    title: `데모 행사 ${n} (실제 행사 아님)`,
    start: addDays(from, s),
    end: addDays(from, s + len),
    addr: "제주시 (데모 주소)",
    tel: null,
    link: conf.detail_link + encodeURIComponent("제주 축제"),
  });
  return [mk(1, -2, 4), mk(2, 2, 1), mk(3, 6, 2), mk(4, 12, 3), mk(5, 20, 0)].filter((e) => e.end >= from && e.start <= to);
}

async function getJson(url: string, timeout = 8000): Promise<unknown> {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeout) });
  const body = await res.text();
  try {
    return JSON.parse(body);
  } catch {
    const code = body.match(/<returnReasonCode>(\d+)</)?.[1] ?? "";
    throw new ApiError(`not json (HTTP ${res.status}${code ? ` code ${code}` : ""})`, ["20", "30", "31"].includes(code), code);
  }
}

/** 관광공사 상세의 homepage는 '<a href="https://...">...</a>' 같은 글이라 첫 https 주소만 꺼낸다 */
export function homepageUrl(v: unknown): string | null {
  const m = String(v ?? "").match(/https?:\/\/[^\s"'<>]+/i);
  return m ? m[0].replace(/^http:\/\//i, "https://") : null;
}

async function fetchLive(key: string, from: Ymd, to: Ymd): Promise<JejuEvent[]> {
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  // 오래 이어지는 행사(전시 등)도 잡히게 시작일 기준을 lookback_days 앞당겨 받고, 100개씩 끝 쪽까지(최대 10쪽) 받은 뒤 날짜로 거른다
  const raw: unknown[] = [];
  for (let page = 1; page <= 10; page++) {
    const params = new URLSearchParams({
      numOfRows: "100",
      pageNo: String(page),
      MobileOS: "ETC",
      MobileApp: "jeju-haru",
      _type: "json",
      arrange: "A",
      eventStartDate: compact(addDays(from, -conf.lookback_days)),
      [conf.region_param]: conf.region_code,
    });
    const items = eventItems(await getJson(`${conf.endpoint}?serviceKey=${keyPart}&${params}`));
    raw.push(...items);
    if (items.length < 100) break;
  }
  const events = parseEvents(raw, from, to, conf.detail_link);
  // 공식 홈페이지가 있으면 그 주소로(행사가 적어 앞 20개만, 하나가 실패해도 나머지는 그대로)
  await Promise.all(
    events.slice(0, 20).map(async (e) => {
      try {
        const p = new URLSearchParams({ MobileOS: "ETC", MobileApp: "jeju-haru", _type: "json", contentId: e.id });
        const [d] = eventItems(await getJson(`${conf.detail_endpoint}?serviceKey=${keyPart}&${p}`, 5000));
        const home = homepageUrl(d?.homepage);
        if (home) Object.assign(e, { link: home, linkType: "official" });
      } catch {
        /* 검색 링크 그대로 */
      }
    }),
  );
  return events;
}

function reason(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === "22") return "오늘 조회 한도를 넘었어요(공공데이터포털 코드 22, 자정에 다시 풀려요)";
    if (err.code === "01") return "한국관광공사 서버에 일시적인 오류가 있어요(코드 01). 잠시 뒤 다시 시도해 주세요";
    if (err.code === "05") return "제공기관 서버에 연결되지 않아요(코드 05)";
    if (err.code) return `공공데이터포털 오류 코드 ${err.code}`;
  }
  return "행사 정보를 받지 못했어요";
}

/** 데모 자료 묶음(키가 없을 때, 개발 중 ?simulate=demo 시험용) */
export function demoPayload(now: Date = new Date(), notice?: string): EventsPayload {
  const from = kst(now).ymd;
  const to = addDays(from, conf.days_ahead - 1);
  return { from, to, source, fetchedAt: now.toISOString(), mode: "demo", events: demoEvents(from, to), verified: false, notice };
}

export async function getEvents(now: Date = new Date()): Promise<EventsPayload> {
  const from = kst(now).ymd;
  const to = addDays(from, conf.days_ahead - 1);
  const base = { from, to, source, fetchedAt: now.toISOString() };
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  const demo = (notice?: string): EventsPayload => demoPayload(now, notice);
  if (!key) return demo();
  if (last && last.day === from && now.getTime() - last.at < TTL) return last.data;
  try {
    // 비짓제주는 날짜가 없어 행사를 더하지 않고, 같은 행사에 공식 안내 주소·사진만 붙인다(키가 없거나 실패하면 빈 목록)
    // KOPIS 공연은 키(KOPIS_API_KEY)가 있을 때만 부른다
    const kopisKey = process.env.KOPIS_API_KEY;
    const [tour, culture, vj, kop] = await Promise.allSettled([
      fetchLive(key, from, to),
      fetchCulture(key, from, to, conf.lookback_days),
      catalog("events"),
      kopisKey ? fetchKopis(kopisKey, from, to) : Promise.resolve(null),
    ]);
    if (tour.status === "rejected") throw tour.reason;
    let extraStatus: "live" | "pending" | "error" | "stale" = culture.status === "fulfilled" ? "live" : culture.reason instanceof ApiError && culture.reason.notApproved ? "pending" : "error";
    if (culture.status === "rejected" && extraStatus === "error") console.warn("[events] 문화정보 실패:", culture.reason instanceof Error ? culture.reason.message : "");
    let extraList = culture.status === "fulfilled" ? culture.value : [];
    if (culture.status === "fulfilled") lastCulture = { at: now.getTime(), list: culture.value };
    else if (extraStatus === "error" && lastCulture && now.getTime() - lastCulture.at < STALE_MAX) {
      // 이 출처만 실패: 마지막 성공 자료를 오늘 날짜에 맞게 다시 걸러 보여 주고, 화면에 "마지막으로 받은 자료"라고 알린다
      extraList = lastCulture.list.filter((e) => e.end >= from && e.start <= to);
      extraStatus = "stale";
    }
    // KOPIS: 성공 → 그대로, 키 오류 → 승인 대기, 그 밖의 실패 → 마지막 성공본(있으면)
    let kopStatus: "live" | "pending" | "error" | "stale" = kop.status === "fulfilled" ? "live" : kop.reason instanceof ApiError && kop.reason.notApproved ? "pending" : "error";
    let kopList = kop.status === "fulfilled" ? (kop.value ?? []) : [];
    if (kop.status === "fulfilled" && kop.value) lastKopis = { at: now.getTime(), list: kop.value };
    if (kop.status === "rejected") {
      console.warn("[events] KOPIS 실패:", kop.reason instanceof Error ? kop.reason.message : "");
      if (kopStatus === "error" && lastKopis && now.getTime() - lastKopis.at < STALE_MAX) {
        kopList = lastKopis.list.filter((e) => e.end >= from && e.start <= to);
        kopStatus = "stale";
      }
    }
    const curated = curatedEvents(from, to);
    if (curated.invalid) console.warn(`[events] 직접 정리 파일에서 형식이 틀린 항목 ${curated.invalid}개를 뺐어요`);
    const merged = mergeEvents(tour.value, extraList, kopList, curated.events);
    const vjItems = vj.status === "fulfilled" ? vj.value : [];
    const { events, matched } = enrichEvents(merged, vjItems);
    const data: EventsPayload = {
      ...base,
      mode: "live",
      events,
      verified: conf.verified,
      extra: [{ name: cultureSource.name, url: cultureSource.url, status: extraStatus, count: extraList.length, verified: cultureSource.verified, ...(extraStatus === "stale" && lastCulture ? { fetchedAt: new Date(lastCulture.at).toISOString() } : {}) },
        ...(kopisKey
          ? [{ name: kopisSource.name, url: kopisSource.url, status: kopStatus, count: kopList.length, verified: kopisSource.verified, label: "공연", ...(kopStatus === "stale" && lastKopis ? { fetchedAt: new Date(lastKopis.at).toISOString() } : {}) }]
          : []),
        ...(process.env.VISITJEJU_API_KEY
          ? [{ name: vjSource.name, url: vjSource.url, status: vjItems.length ? ("live" as const) : ("error" as const), count: matched, verified: vjSource.verified, label: "공식 안내·사진", liveText: `${matched}개 행사에 비짓제주 공식 안내를 연결했어요` }]
          : []),
      ],
    };
    last = { at: now.getTime(), day: from, data };
    return data;
  } catch (err) {
    if (err instanceof ApiError && err.notApproved) return demo("행사 정보 API 활용신청이 승인되기 전이라 데모 자료를 보여 드려요.");
    // 마지막 성공 자료가 있으면 그걸 보여 주고 알린다(오늘 날짜에 맞게 다시 거른다)
    if (last && now.getTime() - last.at < STALE_MAX) {
      const events = last.data.events.filter((e) => e.end >= from && e.start <= to);
      return { ...last.data, ...base, events, fetchedAt: last.data.fetchedAt, stale: true, notice: `${reason(err)}. 마지막으로 받은 자료예요.` };
    }
    throw new Error(reason(err));
  }
}
