// 임시 확인용(확인 뒤 삭제): 공연·전시 응답의 항목 이름과 지역 값만 보여 준다. 키는 응답에 넣지 않는다.
// ?op=period2|area2 와 나머지 질의를 그대로 넘겨 조건 이름을 시험한다.
import { NextResponse } from "next/server";
import { cultureItems } from "@/lib/events/culture";

export const dynamic = "force-dynamic";
const BASE = "https://apis.data.go.kr/B553457/cultureinfo/";

export async function GET(req: Request) {
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  if (!key) return NextResponse.json({ error: "no key" });
  const keyPart = key.includes("%") ? key : encodeURIComponent(key);
  const u = new URL(req.url);
  const op = u.searchParams.get("op") === "area2" ? "area2" : "period2";
  const p = new URLSearchParams();
  for (const [k, v] of u.searchParams) if (k !== "op" && k.toLowerCase() !== "servicekey") p.set(k, v);
  const res = await fetch(`${BASE}${op}?serviceKey=${keyPart}&${p}`, { cache: "no-store", signal: AbortSignal.timeout(9000) });
  const text = await res.text();
  const total = text.match(/<totalCount>(\d+)</)?.[1];
  const hdr = [...text.matchAll(/<(numOfrows|numOfRows|PageNo|pageNo|cPage|rows)>(\d+)</g)].map((m) => `${m[1]}=${m[2]}`);
  try {
    const items = cultureItems(text);
    const areas: Record<string, number> = {};
    for (const i of items) areas[i.area || "(빈칸)"] = (areas[i.area || "(빈칸)"] ?? 0) + 1;
    return NextResponse.json({ op, sent: p.toString(), http: res.status, total, hdr, n: items.length, areas, first: items.slice(0, 3).map((i) => `${i.area}|${i.sigungu}|${i.place}|${i.title}|${i.startDate}-${i.endDate}`) });
  } catch (e) {
    return NextResponse.json({ op, sent: p.toString(), http: res.status, error: String(e), head: text.slice(0, 400) });
  }
}
