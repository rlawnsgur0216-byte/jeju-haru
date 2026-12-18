// 임시 진단용(진단 끝나면 삭제): 행사 소스별로 받은 건수와 거르는 단계별 건수만 보여 준다. 키와 행사 원문은 돌려주지 않는다.
import tourConf from "@/data/events-source.json";
import cultConf from "@/data/culture-source.json";
import { addDays, kst } from "@/lib/date";
import { eventItems, parseEvents } from "@/lib/events/parse";
import { cultureItems, parseCulture } from "@/lib/events/culture";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const compact = (d: string) => d.replaceAll("-", "");

export async function GET(req: Request) {
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  if (!key) return Response.json({ error: "no key" });
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const u = new URL(req.url);
  const days = Number(u.searchParams.get("days") ?? tourConf.days_ahead);
  const back = u.searchParams.get("back") ?? "90";
  const from = kst(new Date()).ymd;
  const to = addDays(from, days - 1);
  const startFrom = back === "all" ? "2015-01-01" : addDays(from, -Number(back));
  const out: Record<string, unknown> = { from, to, startFrom };

  // 관광공사: 쪽마다 받기
  try {
    const raw: any[] = [];
    let total: unknown = null;
    for (let page = 1; page <= 5; page++) {
      const p = new URLSearchParams({ numOfRows: "100", pageNo: String(page), MobileOS: "ETC", MobileApp: "jeju-haru", _type: "json", arrange: "A", eventStartDate: compact(startFrom), [tourConf.region_param]: tourConf.region_code });
      const j = await (await fetch(`${tourConf.endpoint}?serviceKey=${keyPart}&${p}`, { cache: "no-store" })).json();
      total = j?.response?.body?.totalCount;
      const items = eventItems(j);
      raw.push(...items);
      if (items.length < 100) break;
    }
    const parsed = parseEvents(raw, from, to, tourConf.detail_link);
    const fields = [...new Set(raw.flatMap((r) => Object.keys(r)))];
    out.tour = {
      totalCount: total,
      received: raw.length,
      endedBeforeToday: raw.filter((r) => String(r.eventenddate) < compact(from)).length,
      startsAfterTo: raw.filter((r) => String(r.eventstartdate) > compact(to)).length,
      kept: parsed.length,
      ongoingKept: parsed.filter((e) => e.start <= from).length,
      withImage: parsed.filter((e) => e.image).length,
      fields,
    };
  } catch (e) {
    out.tour = { error: String(e) };
  }

  // 문화정보: 쪽마다 받기
  try {
    const raw: Record<string, string>[] = [];
    let total: string | undefined;
    let pages = 0;
    for (let page = 1; page <= 10; page++) {
      const p = new URLSearchParams({ from: compact(startFrom), to: compact(to), PageNo: String(page), numOfrows: "100", [cultConf.region_param]: cultConf.region_value });
      const xml = await (await fetch(`${cultConf.endpoint}?serviceKey=${keyPart}&${p}`, { cache: "no-store" })).text();
      total = xml.match(/<totalCount>(\d+)</)?.[1];
      const items = cultureItems(xml);
      raw.push(...items);
      pages = page;
      if (items.length < 100) break;
    }
    const parsed = parseCulture(raw, from, to);
    const realm: Record<string, number> = {};
    for (const r of raw) realm[r.realmName || "(없음)"] = (realm[r.realmName || "(없음)"] ?? 0) + 1;
    const keptRealm: Record<string, number> = {};
    for (const e of parsed) keptRealm[e.kind ?? "?"] = (keptRealm[e.kind ?? "?"] ?? 0) + 1;
    out.culture = {
      totalCount: total,
      pages,
      received: raw.length,
      endedBeforeToday: raw.filter((r) => (r.endDate ?? "").replace(/\D/g, "") < compact(from)).length,
      startsAfterTo: raw.filter((r) => (r.startDate ?? "").replace(/\D/g, "") > compact(to)).length,
      notJeju: raw.filter((r) => r.area && !r.area.includes("제주")).length,
      kept: parsed.length,
      ongoingKept: parsed.filter((e) => e.start <= from).length,
      withUrl: raw.filter((r) => /^https?:/.test(r.url ?? "")).length,
      keptWithOfficialLink: parsed.filter((e) => !e.link.includes("search.naver.com")).length,
      realmReceived: realm,
      realmKept: keptRealm,
      longOver180Days: parsed.filter((e) => (Date.parse(e.end) - Date.parse(e.start)) / 86400000 >= 180).length,
      fields: [...new Set(raw.flatMap((r) => Object.keys(r)))],
    };
  } catch (e) {
    out.culture = { error: String(e) };
  }
  // 전국 기간 목록(period2)에서 장소·시군 이름으로 제주 찾기: area2(sido=제주)가 빠뜨리는 게 있는지
  if (u.searchParams.get("period2")) {
    try {
      const raw: Record<string, string>[] = [];
      let total: string | undefined;
      for (let page = 1; page <= 40; page++) {
        const p = new URLSearchParams({ from: compact(from), to: compact(to), PageNo: String(page), numOfrows: "100" });
        const xml = await (await fetch(`${cultConf.endpoint.replace("area2", "period2")}?serviceKey=${keyPart}&${p}`, { cache: "no-store" })).text();
        total = xml.match(/<totalCount>(\d+)</)?.[1];
        const items = cultureItems(xml);
        raw.push(...items);
        if (items.length < 100) break;
      }
      const jeju = raw.filter((r) => /제주|서귀포/.test([r.area, r.sigungu, r.place].join(" ")));
      const titles = new Set(parseCulture(raw.filter((r) => /제주|서귀포/.test([r.area, r.sigungu, r.place].join(" "))).map((r) => ({ ...r, area: r.area || "제주" })), from, to).map((e) => e.title));
      out.period2 = { total, received: raw.length, jejuByText: jeju.length, jejuEmptyArea: jeju.filter((r) => !r.area).length, jejuKeptTitles: titles.size };
    } catch (e) {
      out.period2 = { error: String(e) };
    }
  }
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
