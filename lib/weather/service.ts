// 서버 전용: 기상청 자료를 받아 화면용 형태로 합치고, 캐시와 실패 대비를 맡는다.
import kmaConf from "@/data/kma.json";
import { kst, addDays } from "../date";
import type { Place } from "../locations";
import { demoWeather } from "./demo";
import { fetchKma, groupVilage, hourlySlots, restOfToday, timelineSlots, mergeDay, midDay, midTmFc, summarizeShortDay, condFrom, type KmaRaw } from "./kma";
import type { WeatherPayload } from "./types";

const TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, { at: number; payload: WeatherPayload }>();

const SOURCE = {
  name: "기상청 단기예보·중기예보 (공공데이터포털)",
  url: "https://www.data.go.kr/data/15084084/openapi.do",
  license: kmaConf.license,
};

/** 중기예보(풍속 없음)로 채운 첫날을 찾아 안내 문구를 만든다. 발표 시각에 따라 4일째 또는 5일째부터다. */
export function windNoteFor(daily: { source: string }[]): string {
  const i = daily.findIndex((d) => d.source !== "short");
  return i < 0 ? "7일 모두 단기예보라 바람까지 보여 드려요." : `${i + 1}일째부터는 중기예보에 풍속 항목이 없어 바람을 표시하지 않아요.`;
}

export function composeWeather(place: Place, raw: KmaRaw, now: Date): WeatherPayload {
  const k = kst(now);
  const grid = groupVilage(raw.vilage);
  const early = groupVilage(raw.vilageEarly ?? []);
  const obs: Record<string, string> = {};
  for (const it of raw.ncst) if (it.obsrValue !== undefined) obs[it.category] = it.obsrValue;
  const nearest = grid.get(k.ymd)?.get(`${String(k.hour + 1).padStart(2, "0")}00`) ?? grid.get(k.ymd)?.get(`${String(k.hour).padStart(2, "0")}00`);
  const nowCond = condFrom(nearest?.SKY ? Number(nearest.SKY) : null, obs.PTY ? Number(obs.PTY) : null);
  const current = {
    temp: obs.T1H !== undefined ? Math.round(Number(obs.T1H)) : null,
    cond: nowCond,
    wind: obs.WSD !== undefined ? Number(obs.WSD) : null,
  };
  const mid = midTmFc(now);
  const daily = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(k.ymd, i);
    const day = i === 0 ? mergeDay(early.get(date), grid.get(date)) : grid.get(date);
    return (day && summarizeShortDay(date, day)) || midDay(date, mid.date, raw.midLand, raw.midTa);
  });
  return {
    mode: "live",
    place: { id: place.id, name: place.name, nx: place.nx, ny: place.ny },
    now: { ...current, observedAt: raw.bases.ncst },
    today: { tmax: daily[0].tmax, tmin: daily[0].tmin },
    hourly: hourlySlots({ ymd: k.ymd, hour: k.hour }, grid, current),
    daily,
    rest: restOfToday({ ymd: k.ymd, hour: k.hour }, grid, current),
    timeline: timelineSlots({ ymd: k.ymd, hour: k.hour }, grid),
    issued: { ncst: raw.bases.ncst, short: raw.bases.vilage, mid: raw.bases.mid },
    fetchedAt: now.toISOString(),
    windNote: windNoteFor(daily),
    source: SOURCE,
  };
}

export async function getWeather(place: Place, opts: { simulateFail?: boolean; now?: Date } = {}): Promise<WeatherPayload> {
  const now = opts.now ?? new Date();
  const key = process.env.DATA_GO_KR_SERVICE_KEY;
  if (!key) return demoWeather(place, now);

  const hit = cache.get(place.id);
  if (hit && now.getTime() - hit.at < TTL_MS && !opts.simulateFail) return hit.payload;

  try {
    if (opts.simulateFail) throw new Error("simulated");
    const taReg = (kmaConf.mid_term.ta_reg_ids as Record<string, string>)[place.mid_ta];
    const raw = await fetchKma(key, place.nx, place.ny, taReg, now);
    const payload = composeWeather(place, raw, now);
    cache.set(place.id, { at: now.getTime(), payload });
    return payload;
  } catch (err) {
    console.error("[weather] 기상청 호출 실패:", err instanceof Error ? err.message : "unknown");
    if (hit) {
      return {
        ...hit.payload,
        stale: true,
        notice: "기상청 연결이 잠시 안 돼서 마지막으로 받은 자료를 보여 주고 있어요.",
      };
    }
    throw err;
  }
}
