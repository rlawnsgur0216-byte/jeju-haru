// 홈 "오늘 할 일" 탭: 내가 오늘 하기로 적은 일. 이 기기(localStorage)에만 두고 서버로 보내지 않는다.
// 날짜(Asia/Seoul)별로 저장하고, 14일이 지난 날은 지운다. 어제 못 한 일은 버튼으로 오늘로 가져올 수 있다.
import { addDays, diffDays, type Ymd } from "./date";

export const MYTODO_KEY = "jh.mytodo";
export const MYTODO_TEXT_MAX = 60;
export const MYTODO_DAY_MAX = 30;
export const MYTODO_KEEP_DAYS = 14;

export interface MyTodo {
  id: string;
  text: string;
  done: boolean;
}
export type MyTodoDays = Record<Ymd, MyTodo[]>;

const isItem = (x: unknown): x is MyTodo =>
  !!x && typeof (x as MyTodo).id === "string" && typeof (x as MyTodo).text === "string" && typeof (x as MyTodo).done === "boolean";

export function parseMyTodo(raw: string | null): MyTodoDays {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: MyTodoDays = {};
    for (const [day, list] of Object.entries(v)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Array.isArray(list)) continue;
      out[day] = list.filter(isItem).slice(0, MYTODO_DAY_MAX);
    }
    return out;
  } catch {
    return {};
  }
}

/** 오래된 날(14일 넘게 지난 날)과 빈 날은 지운다 */
export function pruneMyTodo(days: MyTodoDays, today: Ymd): MyTodoDays {
  const out: MyTodoDays = {};
  for (const [day, list] of Object.entries(days)) {
    if (list.length && diffDays(today, day) < MYTODO_KEEP_DAYS) out[day] = list;
  }
  return out;
}

/** 글을 다듬는다: 앞뒤 공백·줄바꿈·제어 문자 제거, 60자까지. 비면 null */
export function cleanTodoText(text: string): string | null {
  const t = text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MYTODO_TEXT_MAX);
  return t || null;
}

export function addMyTodo(days: MyTodoDays, today: Ymd, text: string, id: string): MyTodoDays | null {
  const t = cleanTodoText(text);
  const list = days[today] ?? [];
  if (!t || list.length >= MYTODO_DAY_MAX) return null;
  return pruneMyTodo({ ...days, [today]: [...list, { id, text: t, done: false }] }, today);
}

export function toggleMyTodo(days: MyTodoDays, today: Ymd, id: string): MyTodoDays {
  return { ...days, [today]: (days[today] ?? []).map((x) => (x.id === id ? { ...x, done: !x.done } : x)) };
}

export function removeMyTodo(days: MyTodoDays, today: Ymd, id: string): MyTodoDays {
  return pruneMyTodo({ ...days, [today]: (days[today] ?? []).filter((x) => x.id !== id) }, today);
}

/** 어제 못 한 일(오늘 목록에 같은 글이 없는 것) */
export function leftovers(days: MyTodoDays, today: Ymd): MyTodo[] {
  const have = new Set((days[today] ?? []).map((x) => x.text));
  return (days[addDays(today, -1)] ?? []).filter((x) => !x.done && !have.has(x.text));
}

/** 어제 못 한 일을 오늘로 옮긴다(어제 목록에서는 뺀다). 하루 최대 개수를 넘지 않는다. */
export function carryOver(days: MyTodoDays, today: Ymd, newId: (i: number) => string): MyTodoDays {
  const left = leftovers(days, today);
  const list = days[today] ?? [];
  const room = Math.max(0, MYTODO_DAY_MAX - list.length);
  const moved = left.slice(0, room);
  const movedIds = new Set(moved.map((x) => x.id));
  const y = addDays(today, -1);
  return pruneMyTodo(
    {
      ...days,
      [y]: (days[y] ?? []).filter((x) => !movedIds.has(x.id)),
      [today]: [...list, ...moved.map((x, i) => ({ id: newId(i), text: x.text, done: false }))],
    },
    today,
  );
}

// ---------- 자동 할 일(lib/autotodo.ts)의 체크·숨김 상태: 날짜별로 id만 저장 ----------
export const AUTO_KEY = "jh.mytodo.auto";
export interface AutoState {
  done: string[];
  hidden: string[];
}
export type AutoDays = Record<Ymd, AutoState>;

const strList = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string").slice(0, 50) : []);

export function parseAuto(raw: string | null): AutoDays {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: AutoDays = {};
    for (const [d, s] of Object.entries(v)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !s || typeof s !== "object") continue;
      out[d] = { done: strList((s as AutoState).done), hidden: strList((s as AutoState).hidden) };
    }
    return out;
  } catch {
    return {};
  }
}

/** 오늘 것만 남긴다(자동 할 일은 날마다 새로 만들어지므로) */
function onlyToday(today: Ymd, s: AutoState): AutoDays {
  return s.done.length || s.hidden.length ? { [today]: s } : {};
}

export function toggleAuto(days: AutoDays, today: Ymd, id: string): AutoDays {
  const s = days[today] ?? { done: [], hidden: [] };
  const done = s.done.includes(id) ? s.done.filter((x) => x !== id) : [...s.done, id];
  return onlyToday(today, { ...s, done });
}

export function hideAuto(days: AutoDays, today: Ymd, id: string): AutoDays {
  const s = days[today] ?? { done: [], hidden: [] };
  return onlyToday(today, { ...s, hidden: [...new Set([...s.hidden, id])] });
}

export function showAllAuto(days: AutoDays, today: Ymd): AutoDays {
  const s = days[today] ?? { done: [], hidden: [] };
  return onlyToday(today, { ...s, hidden: [] });
}
