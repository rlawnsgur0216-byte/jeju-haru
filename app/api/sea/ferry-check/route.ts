/* eslint-disable @typescript-eslint/no-explicit-any */
// 임시 확인용(2026-12-17): 여객선 운항상태 응답의 항로·상태 이름을 모아 본다. 키는 내보내지 않는다. 확인 뒤 지운다.
import { kst } from "@/lib/date";
import { itemsOf } from "@/lib/sea/parse";

export const dynamic = "force-dynamic";

export async function GET() {
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  if (!key) return Response.json({ error: "no key" }, { status: 503 });
  const ymd = kst(new Date()).ymd.replace(/-/g, "");
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const items: any[] = [];
  let head: unknown = null;
  let total = 0;
  for (let p = 1; p <= 5; p++) {
    const res = await fetch(`https://apis.data.go.kr/B554035/ferry-route-info-v4/get-ferry-route-info-v4?serviceKey=${keyPart}&pageNo=${p}&numOfRows=1000&dataType=JSON&rlvtYmd=${ymd}`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    const json = await res.json();
    head = (json?.response ?? json)?.header;
    total = Number((json?.response ?? json)?.body?.totalCount ?? 0);
    const got = itemsOf(json);
    items.push(...got);
    if (got.length < 1000 || items.length >= total) break;
  }
  const routes: Record<string, string[]> = {};
  for (const it of items) {
    const r = `${it.lcns_seawy_nm} | ${it.nvg_seawy_nm}`;
    routes[r] ??= [];
    if (!routes[r].includes(it.psnshp_nm)) routes[r].push(it.psnshp_nm);
  }
  const stts = [...new Set(items.map((it) => `${it.nvg_stts_cd}:${it.nvg_stts_nm}`))];
  const combos: Record<string, number> = {};
  for (const it of items) {
    const k = [it.lcns_seawy_nm, it.nvg_seawy_nm, it.psnshp_nm, it.nvg_stts_nm].join(" | ");
    combos[k] = (combos[k] ?? 0) + 1;
  }
  return Response.json({ ymd, head, total, count: items.length, stts, routes }, { headers: { "Cache-Control": "no-store" } });
}
