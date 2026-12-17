// 임시 확인용(2026-12-17): 여객선 운항상태 응답의 항로·상태 이름을 모아 본다. 키는 내보내지 않는다. 확인 뒤 지운다.
import { kst } from "@/lib/date";
import { itemsOf } from "@/lib/sea/parse";

export const dynamic = "force-dynamic";

export async function GET() {
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  if (!key) return Response.json({ error: "no key" }, { status: 503 });
  const ymd = kst(new Date()).ymd.replace(/-/g, "");
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const res = await fetch(`https://apis.data.go.kr/B554035/ferry-route-info-v4/get-ferry-route-info-v4?serviceKey=${keyPart}&pageNo=1&numOfRows=1000&dataType=JSON&rlvtYmd=${ymd}`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  const json = await res.json();
  const head = (json?.response ?? json)?.header;
  const total = (json?.response ?? json)?.body?.totalCount;
  const items = itemsOf(json);
  const combos: Record<string, number> = {};
  for (const it of items) {
    const k = [it.lcns_seawy_nm, it.nvg_seawy_nm, it.psnshp_nm, it.nvg_stts_nm].join(" | ");
    combos[k] = (combos[k] ?? 0) + 1;
  }
  return Response.json({ ymd, head, total, count: items.length, fields: items[0] ? Object.keys(items[0]) : [], sample: items.slice(0, 3), combos }, { headers: { "Cache-Control": "no-store" } });
}
