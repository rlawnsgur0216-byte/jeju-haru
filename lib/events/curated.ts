// 직접 정리한 제주 행사(data/curated-events.json) → 화면용 행사. 형식이 틀린 항목은 조용히 빼고(앱이 죽지 않게) 개수만 알린다.
import { z } from "zod";
import raw from "@/data/curated-events.json";
import { toValidYmd, type Ymd } from "../date";
import type { JejuEvent } from "./types";

const ymd = z.string().refine((v) => toValidYmd(v) !== null);
const url = z.string().regex(/^https:\/\//);
const Item = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,60}$/),
  title: z.string().min(1).max(80),
  start: ymd,
  end: ymd,
  place: z.string().max(80).nullable().optional(),
  kind: z.string().max(20).nullable().optional(),
  homepage: url.nullable().optional(),
  image: url.nullable().optional(),
  source_url: url,
  verifiedAt: ymd,
  verified: z.boolean(),
});

const SEARCH = "https://search.naver.com/search.naver?query=";

export function parseCurated(items: unknown[], from: Ymd, to: Ymd): { events: JejuEvent[]; invalid: number } {
  const events: JejuEvent[] = [];
  let invalid = 0;
  for (const it of items) {
    const p = Item.safeParse(it);
    if (!p.success || p.data.end < p.data.start) {
      invalid++;
      continue;
    }
    const e = p.data;
    if (e.end < from || e.start > to) continue;
    events.push({
      id: `curated-${e.id}`,
      title: e.title,
      start: e.start,
      end: e.end,
      addr: e.place ?? null,
      tel: null,
      link: e.homepage ?? SEARCH + encodeURIComponent(`제주 ${e.title}`),
      linkType: e.homepage ? "official" : "search",
      origin: "curated",
      kind: e.kind ?? undefined,
      image: e.image ?? null,
      verified: e.verified,
    });
  }
  return { events, invalid };
}

export const curatedEvents = (from: Ymd, to: Ymd) => parseCurated((raw as { items: unknown[] }).items, from, to);
