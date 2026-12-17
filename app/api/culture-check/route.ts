// 임시 확인용(확인 뒤 삭제): 공연·전시 응답의 항목 이름과 지역 값만 보여 준다. 키는 응답에 넣지 않는다.
import { NextResponse } from "next/server";
import conf from "@/data/culture-source.json";
import { cultureItems } from "@/lib/events/culture";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  if (!key) return NextResponse.json({ error: "no key" });
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const u = new URL(req.url);
  const withSido = u.searchParams.get("sido") !== "0";
  const p: Record<string, string> = { from: "20261101", to: "20270116", cPage: "1", rows: "100" };
  if (withSido) p[conf.region_param] = conf.region_value;
  const res = await fetch(`${conf.endpoint}?serviceKey=${keyPart}&${new URLSearchParams(p)}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  const text = await res.text();
  const total = text.match(/<totalCount>(\d+)</)?.[1];
  try {
    const items = cultureItems(text);
    const keys = [...new Set(items.flatMap((i) => Object.keys(i)))];
    const sample = items.slice(0, 8).map((i) => ({ title: i.title, start: i.startDate, end: i.endDate, area: i.area, sigungu: i.sigungu, place: i.place, realm: i.realmName, sido: i.sido }));
    const areas: Record<string, number> = {};
    for (const i of items) areas[i.area ?? i.sido ?? "(없음)"] = (areas[i.area ?? i.sido ?? "(없음)"] ?? 0) + 1;
    return NextResponse.json({ withSido, http: res.status, total, n: items.length, keys, areas, sample });
  } catch (e) {
    return NextResponse.json({ withSido, http: res.status, error: String(e), head: text.slice(0, 300).replace(/serviceKey=[^&"<]*/g, "serviceKey=***") });
  }
}
