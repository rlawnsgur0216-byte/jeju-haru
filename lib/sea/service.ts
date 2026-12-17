// 서버 전용: 바다·하늘 자료 5가지를 공공데이터포털에서 받아 합친다.
// 자료마다 따로 캐시하고, 실패하면 그 자료만 마지막 성공 값(stale)이나 오류로 보여 준다.
// 키가 없거나 활용신청 승인 전(등록 안 된 키)이면 그 자료는 데모로 보여 준다.
import { unstable_cache } from "next/cache";
import conf from "@/data/sea-stations.json";
import { kst, addDays, type Ymd } from "../date";
import { distanceKm, type Place } from "../locations";
import { approxSun, demoAir, demoFerry, demoTideDay, demoWarnings } from "./demo";
import { ApiError, itemsOf, parseAir, parseFerry, parseTide, parseWarnings, sunDay } from "./parse";
import type { AirData, FerryData, Part, SeaPayload, SourceInfo, SunDay, TideData, WarningData } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */

const MIN = 60 * 1000;
const STALE_MAX = 24 * 60 * MIN;
const cache = new Map<string, { at: number; data: unknown }>();

const src = (c: { source_name: string; source_url: string; license: string }): SourceInfo => ({ name: c.source_name, url: c.source_url, license: c.license });
const compact = (ymd: Ymd) => ymd.replaceAll("-", "");

async function getJson(url: string, key: string): Promise<any> {
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const res = await fetch(url.replace("{KEY}", keyPart), { cache: "no-store", signal: AbortSignal.timeout(8000) });
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    if (/SERVICE_KEY_IS_NOT_REGISTERED|<returnReasonCode>30</.test(text)) throw new ApiError("not registered", true, "30");
    const code = text.match(/<returnReasonCode>(\d+)</)?.[1] ?? "";
    throw new ApiError(`not json (HTTP ${res.status}${code ? ` code ${code}` : ""})`, false, code);
  }
  return json;
}
async function getText(url: string, key: string): Promise<string> {
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const res = await fetch(url.replace("{KEY}", keyPart), { cache: "no-store", signal: AbortSignal.timeout(8000) });
  return res.text();
}

interface PartOpts<T> {
  cacheKey: string;
  ttl: number;
  source: SourceInfo;
  verified: boolean;
  key: string | undefined;
  now: Date;
  forceDemo?: boolean;
  fetcher: (key: string) => Promise<T>;
  demo: () => T;
}

async function part<T>(o: PartOpts<T>): Promise<Part<T>> {
  const base = { source: o.source, verified: o.verified };
  if (!o.key || o.forceDemo) {
    return { ...base, status: "demo", data: o.demo(), fetchedAt: null, notice: "공공데이터 키 연결 전이라 데모예요." };
  }
  const hit = cache.get(o.cacheKey);
  const t = o.now.getTime();
  if (hit && t - hit.at < o.ttl) return { ...base, status: "live", data: hit.data as T, fetchedAt: new Date(hit.at).toISOString() };
  try {
    const data = await o.fetcher(o.key);
    cache.set(o.cacheKey, { at: t, data });
    return { ...base, status: "live", data, fetchedAt: o.now.toISOString() };
  } catch (err) {
    if (err instanceof ApiError && err.notApproved) {
      return { ...base, status: "demo", data: o.demo(), fetchedAt: null, notice: "공공데이터 활용신청 승인 전이라 데모예요." };
    }
    console.error(`[sea] ${o.cacheKey} 실패:`, err instanceof Error ? err.message : "unknown");
    if (hit && t - hit.at < STALE_MAX) {
      return { ...base, status: "stale", data: hit.data as T, fetchedAt: new Date(hit.at).toISOString(), notice: "연결이 잠시 안 돼서 마지막으로 받은 자료예요." };
    }
    const code = err instanceof ApiError ? err.code : "";
    // 원인을 알 수 있게 오류 종류만 붙인다(키·주소는 넣지 않음).
    const kind = err instanceof ApiError ? err.message.replace(/serviceKey=[^&\s]*/g, "") : err instanceof Error ? `${err.name}${err.cause instanceof Error ? ` ${err.cause.name}` : ""}` : "unknown";
    const why = code === "05" ? "제공기관 서버에 연결되지 않아요(공공데이터포털 코드 05)" : code === "22" ? "오늘 조회 한도를 넘었어요(공공데이터포털 코드 22, 자정에 다시 풀려요)" : code ? `공공데이터포털 오류(코드 ${code})` : `연결 오류(${kind.slice(0, 60)})`;
    return { ...base, status: "error", data: null, fetchedAt: null, notice: why ? `자료를 불러오지 못했어요: ${why}.` : "자료를 불러오지 못했어요." };
  }
}

export function nearestTideStation(place: Pick<Place, "lat" | "lng">) {
  return [...conf.tide.stations].sort((a, b) => distanceKm(place.lat, place.lng, a.lat, a.lng) - distanceKm(place.lat, place.lng, b.lat, b.lng))[0];
}

export function airPrefer(placeId: string): string[] {
  return (conf.air.prefer as Record<string, string[]>)[placeId] ?? [];
}

// ---------- 자료별 받기 ----------

async function fetchWarnings(key: string): Promise<WarningData> {
  const json = await getJson("https://apis.data.go.kr/1360000/WthrWrnInfoService/getPwnStatus?serviceKey={KEY}&pageNo=1&numOfRows=10&dataType=JSON", key);
  return parseWarnings(itemsOf(json));
}

async function fetchAirAll(key: string): Promise<any[]> {
  const json = await getJson(
    `https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty?serviceKey={KEY}&returnType=json&numOfRows=100&pageNo=1&sidoName=${encodeURIComponent("제주")}&ver=1.0`,
    key,
  );
  return itemsOf(json);
}

async function fetchFerry(key: string, date: Ymd): Promise<FerryData> {
  const all: any[] = [];
  for (let page = 1; page <= 5; page++) {
    const json = await getJson(
      `https://apis.data.go.kr/B554035/ferry-route-info-v4/get-ferry-route-info-v4?serviceKey={KEY}&pageNo=${page}&numOfRows=1000&dataType=JSON&rlvtYmd=${compact(date)}`,
      key,
    );
    const items = itemsOf(json);
    all.push(...items);
    const total = Number((json?.response ?? json)?.body?.totalCount ?? 0);
    if (items.length < 1000 || all.length >= total) break;
  }
  const first = parseFerry(all, conf.ferry.islands, date);
  // 통제된 섬은 운항 스케줄 API로 통제 사유를 한 번 더 찾는다(실패해도 사유만 빠진다)
  const reasons: Record<string, string> = {};
  for (const isl of first.islands) {
    const ship = isl.sailings.find((s) => s.blocked)?.ship;
    if (!ship || reasons[ship]) continue;
    try {
      const json = await getJson(
        `https://apis.data.go.kr/B554035/oprt-schd-info-v2/get-oprt-schd-info-v2?serviceKey={KEY}&pageNo=1&numOfRows=50&dataType=JSON&rlvtYmd=${compact(date)}&psnshpNm=${encodeURIComponent(ship)}`,
        key,
      );
      const it = itemsOf(json).find((x) => x.cntrl_rsn_nm || x.nnavi_rsn_nm || x.cnls_etc_rsn);
      const r = it ? String(it.cntrl_rsn_nm || it.nnavi_rsn_nm || it.cnls_etc_rsn).trim() : "";
      if (r) reasons[ship] = r;
    } catch {
      /* 사유는 선택 정보 */
    }
  }
  return Object.keys(reasons).length ? parseFerry(all, conf.ferry.islands, date, reasons) : first;
}

// 여객선 자료는 하루 2천 건이 넘어 한 번 받을 때 3번씩 호출한다. 개발 계정 하루 호출 한도(코드 22)를 넘지 않도록
// 서버 인스턴스끼리 공유되는 Next 데이터 캐시에 15분 동안 둔다(키는 캐시 이름에 넣지 않음, 실패는 캐시하지 않음).
const sharedFerry = unstable_cache(async (date: Ymd) => fetchFerry(process.env.DATA_GO_KR_SERVICE_KEY ?? "", date), ["ferry-route-v4"], { revalidate: 15 * 60 });
async function ferryCached(key: string, date: Ymd): Promise<FerryData> {
  try {
    return await sharedFerry(date);
  } catch (err) {
    // Next 밖(단위 테스트 등)에서는 공유 캐시가 없어 직접 받는다.
    if (err instanceof Error && /incrementalCache|unstable_cache/i.test(err.message)) return fetchFerry(key, date);
    throw err;
  }
}

async function fetchSunDay(key: string, place: Place, date: Ymd): Promise<SunDay> {
  const ck = `sun:${place.id}:${date}`;
  const hit = cache.get(ck);
  if (hit) return hit.data as SunDay;
  const xml = await getText(
    `https://apis.data.go.kr/B090041/openapi/service/RiseSetInfoService/getLCRiseSetInfo?serviceKey={KEY}&locdate=${compact(date)}&longitude=${place.lng.toFixed(2)}&latitude=${place.lat.toFixed(2)}&dnYn=Y`,
    key,
  );
  const d = sunDay(date, xml);
  cache.set(ck, { at: Date.now(), data: d });
  return d;
}

async function fetchTide(key: string, code: string, name: string, days: Ymd[]): Promise<TideData> {
  const out = await Promise.all(
    days.map(async (date) => {
      const json = await getJson(
        `https://apis.data.go.kr/1192136/tideFcstHghLw/GetTideFcstHghLwApiService?serviceKey={KEY}&obsCode=${code}&reqDate=${compact(date)}&type=json&numOfRows=20&pageNo=1`,
        key,
      );
      const items = itemsOf(json);
      return { date, day: parseTide(items, date), station: items[0]?.obsvtrNm ? String(items[0].obsvtrNm) : null };
    }),
  );
  return { station: out.find((o) => o.station)?.station ?? name, code, days: out.map((o) => o.day) };
}

// ---------- 합치기 ----------

export async function getSea(place: Place, opts: { now?: Date; simulate?: string | null } = {}): Promise<SeaPayload> {
  const now = opts.now ?? new Date();
  const today = kst(now).ymd;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  const sample = opts.simulate === "warn";
  // simulate: warn=특보·통제 예시 데모, demo=특보 없는 데모(화면 검사용). 둘 다 개발 환경에서만 route가 넘긴다.
  const common = { key, now, forceDemo: sample || opts.simulate === "demo" };
  const tideSt = nearestTideStation(place);
  const prefer = airPrefer(place.id);

  const [warnings, air, ferry, sun, tide] = await Promise.all([
    part<WarningData>({
      ...common,
      cacheKey: "warn",
      ttl: 10 * MIN,
      source: src(conf.warning),
      verified: conf.warning.verified,
      fetcher: fetchWarnings,
      demo: () => demoWarnings(sample),
    }),
    part<AirData>({
      ...common,
      cacheKey: `air:${place.id}`,
      ttl: 15 * MIN,
      source: src(conf.air),
      verified: conf.air.verified,
      fetcher: async (k) => {
        const hit = cache.get("air:all");
        const items = hit && now.getTime() - hit.at < 15 * MIN ? (hit.data as any[]) : await fetchAirAll(k);
        if (!hit || now.getTime() - hit.at >= 15 * MIN) cache.set("air:all", { at: now.getTime(), data: items });
        const a = parseAir(items, prefer, conf.air.grade);
        if (!a) throw new ApiError("no station");
        return a;
      },
      demo: () => demoAir(prefer[0] ?? "제주"),
    }),
    part<FerryData>({
      ...common,
      cacheKey: `ferry:${today}`,
      ttl: 15 * MIN,
      source: src(conf.ferry),
      verified: conf.ferry.verified,
      fetcher: (k) => ferryCached(k, today),
      demo: () => demoFerry(today, conf.ferry.islands, sample),
    }),
    part<SunDay[]>({
      ...common,
      cacheKey: `sun:${place.id}:${today}`,
      ttl: 12 * 60 * MIN,
      source: src(conf.sun),
      verified: conf.sun.verified,
      fetcher: (k) => Promise.all(days.map((d) => fetchSunDay(k, place, d))),
      demo: () => days.map((d) => approxSun(d, place.lat, place.lng)),
    }),
    part<TideData>({
      ...common,
      cacheKey: `tide:${tideSt.code}:${today}`,
      ttl: 6 * 60 * MIN,
      source: src(conf.tide),
      verified: conf.tide.verified,
      fetcher: (k) => fetchTide(k, tideSt.code, tideSt.name, days),
      demo: () => ({ station: tideSt.name, code: tideSt.code, days: days.map(demoTideDay) }),
    }),
  ]);

  return {
    place: { id: place.id, name: place.name },
    warnings,
    air,
    ferry,
    sun,
    tide,
    basisNote: `일출·일몰은 ${place.name} 대표 지점, 물때는 ${tideSt.name} 기준이에요.`,
  };
}
