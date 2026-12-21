// "오늘의 일정" 추천 루트의 뼈대: 시간과 할 일 종류만 정한다(장소는 화면에서 카카오 검색으로 실시간으로 채운다).
// 고정 순서가 아니라, 오늘 근처에서 열리는 행사·장날을 먼저 넣고 나머지는 날씨(야외/실내)·이동 수단에 맞는 후보 중에서
// 날짜·동네·이동 수단(과 "다른 루트" 누른 횟수)으로 정해지는 순서로 골라 날마다 조합이 달라진다. 점심·저녁 시간대는 지킨다.
// AI가 지어내지 않는 규칙 기반이다. 지나간 칸은 뺀다.

export type RouteSearch = "oreum" | "park" | "sight" | "museum" | "museum2" | "lunch" | "cafe" | "beach" | "drive" | "dinner";

/** 이동 수단(이 기기에만 저장). 자가용은 지금까지와 같은 풀코스 */
export type Transport = "car" | "transit" | "walk";
export const TRANSPORT_LABEL: Record<Transport, string> = { car: "자가용", transit: "대중교통", walk: "도보" };
export const TRANSPORT_KEY = "jh.transport";
export function parseTransport(v: string | null | undefined): Transport {
  return v === "transit" || v === "walk" ? v : "car";
}

/** 찾는 거리(m): 자가용은 종류별 기본값, 대중교통은 5km까지, 도보는 걸어갈 만한 거리 */
const WALK_M: Record<RouteSearch, number> = { oreum: 2000, park: 1500, sight: 1500, museum: 2000, museum2: 2000, lunch: 1000, cafe: 800, beach: 3500, drive: 3500, dinner: 1000 };
export function searchRadius(search: RouteSearch, transport: Transport, base: number): number {
  if (transport === "walk") return Math.min(base, WALK_M[search]);
  if (transport === "transit") return Math.min(base, 5000);
  return base;
}

export interface RouteStop {
  /** "09:00" */
  time: string;
  minutes: number;
  title: string;
  /** 카카오에서 찾을 장소 종류. 장날 칸은 null(앱의 장터 자료) */
  search: RouteSearch | null;
  market?: { id: string; name: string; km: string };
  event?: RouteEvent;
}

const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** 오늘 열리는 행사(화면이 카카오로 장소 거리를 확인해 이동 수단 범위 안인 것만 넘긴다) */
export interface RouteEvent {
  id: string;
  title: string;
  kind: string | null;
  /** 장소 이름(지도 화면 검색어) */
  venue: string;
  addr: string | null;
  km: string;
  link: string;
}

/** 같은 글자면 같은 순서가 나오는 난수(날짜·동네가 같으면 같은 루트, "다른 루트"를 누르면 바뀜) */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rnd: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ACT: Partial<Record<RouteSearch, { title: string; minutes: number }>> = {
  oreum: { title: "오름 산책", minutes: 120 },
  park: { title: "공원·산책로 걷기", minutes: 60 },
  sight: { title: "관광명소 둘러보기", minutes: 90 },
  cafe: { title: "카페에서 쉬기", minutes: 60 },
  museum: { title: "박물관·전시 관람", minutes: 90 },
  museum2: { title: "또 다른 실내 명소", minutes: 90 },
  drive: { title: "해안도로 드라이브", minutes: 60 },
};

type Item = { minutes: number; title: string; search: RouteSearch | null; market?: RouteStop["market"]; event?: RouteEvent; at?: number };

export function planRoute(input: {
  /** 지금(한국 시각) 하루 중 분: 9시 30분 = 570 */
  nowMin: number;
  mode: "outdoor" | "indoor";
  market?: { id: string; name: string; km: string } | null;
  /** "17:31" */
  sunset?: string | null;
  transport?: Transport;
  /** 오늘 근처에서 열리는 행사(가까운 순) */
  events?: RouteEvent[];
  /** 날짜·동네·이동 수단·"다른 루트" 횟수 */
  seed?: string;
}): RouteStop[] {
  const { nowMin, mode, market, sunset, transport = "car", events = [], seed = "" } = input;
  const rnd = seededRandom(`${seed}:${mode}:${transport}`);
  const gap = transport === "transit" ? 30 : transport === "walk" ? 10 : 20;
  // 오전·오후에 넣을 활동 수: 대중교통은 이동 여유를 두려고 적게
  const perBlock = transport === "transit" ? 1 : 2;

  // 활동 후보: 날씨·이동 수단에 맞는 것만, 순서는 섞는다
  const base: RouteSearch[] =
    mode === "outdoor" ? (transport === "walk" ? ["park", "sight", "cafe"] : ["oreum", "sight", "park", "cafe"]) : ["museum", "cafe", "museum2"];
  const pool = shuffle(base, rnd);
  // 두 번째 실내 명소는 첫 번째 뒤에만
  if (pool.indexOf("museum2") >= 0 && pool.indexOf("museum2") < pool.indexOf("museum")) {
    pool.splice(pool.indexOf("museum2"), 1);
    pool.push("museum2");
  }
  const evs = shuffle(events.slice(0, 4), rnd).slice(0, transport === "car" ? 2 : 1);
  const evItem = (e: RouteEvent): Item => ({ minutes: 90, title: `${e.kind ?? "행사"} 보기`, search: null, event: e });
  const actItem = (k: RouteSearch): Item => ({ ...ACT[k]!, search: k });
  const next = (): Item | null => {
    const k = pool.shift();
    return k ? actItem(k) : null;
  };

  // 오전: 장날은 오전에(장은 일찍 끝난다), 행사가 있으면 반쯤은 오전에
  const morning: Item[] = [];
  if (market) morning.push({ minutes: 60, title: mode === "indoor" ? "오일장 구경(비 오면 짧게)" : "오일장 구경", search: null, market });
  if (evs.length > 1 || (evs.length === 1 && rnd() < 0.4)) morning.push(evItem(evs.shift()!));
  while (morning.length < perBlock) {
    const it = next();
    if (!it) break;
    morning.push(it);
  }
  // 오후: 남은 행사 먼저, 그다음 후보
  const afternoon: Item[] = [];
  while (evs.length && afternoon.length < perBlock) afternoon.push(evItem(evs.shift()!));
  while (afternoon.length < perBlock) {
    const it = next();
    if (!it) break;
    afternoon.push(it);
  }
  // 오전 안에서도 순서를 섞는다(장날은 이른 시간 그대로 둘 수도, 뒤로 갈 수도)
  const am = shuffle(morning, rnd);
  const pm = shuffle(afternoon, rnd);

  const out: Item[] = [];
  let t = 9 * 60;
  const place = (it: Item, at: number) => {
    out.push({ ...it, at });
    t = at + it.minutes + gap;
  };
  for (const it of am) place(it, t);
  place({ minutes: 60, title: "점심", search: "lunch" }, Math.max(t, 12 * 60));
  for (const it of pm) place(it, t);
  if (mode === "outdoor") {
    // 저녁 무렵: 바다 노을(대개) 또는 해안도로 드라이브(자가용)·공원 산책 중 하나
    const ss = sunset && /^\d{2}:\d{2}$/.test(sunset) ? toMin(sunset) : 17 * 60 + 30;
    const r = rnd();
    const eve: Item =
      transport === "car" && r > 0.7
        ? actItem("drive")
        : transport === "walk" && r > 0.75 && !out.some((x) => x.search === "park")
          ? { ...actItem("park"), title: "노을 산책(공원·산책로)" }
          : { minutes: 60, title: sunset ? `바다 노을(일몰 ${sunset})` : "바다 산책", search: "beach" };
    place(eve, Math.max(t, ss - 40));
  }
  place({ minutes: 90, title: "저녁", search: "dinner" }, Math.max(t, 18 * 60));

  // 10분 단위로 맞추고, 이미 끝난 칸은 빼고 진행 중인 칸은 남긴다
  return out
    .map((s) => ({ ...s, at: Math.round(s.at! / 10) * 10 }))
    .filter((s) => s.at + s.minutes > nowMin)
    .map((s) => ({
      time: hm(s.at),
      minutes: s.minutes,
      title: s.title,
      search: s.search,
      ...(s.market ? { market: s.market } : {}),
      ...(s.event ? { event: s.event } : {}),
    }));
}
