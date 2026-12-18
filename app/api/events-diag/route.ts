// 임시 확인용(확인 뒤 삭제): 관광공사 상세(detailCommon2) 응답의 항목 이름과 홈페이지 꺼내기 결과만 본다. 키는 돌려주지 않는다.
import conf from "@/data/events-source.json";
import { eventItems } from "@/lib/events/parse";
import { homepageUrl } from "@/lib/events/service";

export const dynamic = "force-dynamic";

export async function GET() {
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  if (!key) return Response.json({ error: "no key" });
  const k = key.includes("%") ? key : encodeURIComponent(key);
  const base = { MobileOS: "ETC", MobileApp: "jeju-haru", _type: "json" };
  const list = eventItems(await (await fetch(`${conf.endpoint}?serviceKey=${k}&${new URLSearchParams({ ...base, numOfRows: "5", pageNo: "1", arrange: "A", eventStartDate: "20260101", [conf.region_param]: conf.region_code })}`, { cache: "no-store" })).json());
  const out = [];
  for (const it of list.slice(0, 3)) {
    const res = await fetch(`${conf.detail_endpoint}?serviceKey=${k}&${new URLSearchParams({ ...base, contentId: String(it.contentid) })}`, { cache: "no-store" });
    const text = await res.text();
    try {
      const [d] = eventItems(JSON.parse(text));
      out.push({ title: it.title, keys: Object.keys(d ?? {}), homepageRaw: String(d?.homepage ?? "").slice(0, 160), homepage: homepageUrl(d?.homepage) });
    } catch (e) {
      out.push({ title: it.title, error: String(e), body: text.slice(0, 200) });
    }
  }
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
