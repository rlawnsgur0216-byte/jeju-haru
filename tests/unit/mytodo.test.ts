import { describe, expect, it } from "vitest";
import { addMyTodo, carryOver, cleanTodoText, leftovers, parseMyTodo, pruneMyTodo, removeMyTodo, toggleMyTodo, MYTODO_DAY_MAX } from "@/lib/mytodo";

describe("오늘 할 일(기기 저장)", () => {
  it("적기·체크·지우기", () => {
    let d = addMyTodo({}, "2026-12-21", "  동문시장   들르기 \n", "a")!;
    expect(d["2026-12-21"]).toEqual([{ id: "a", text: "동문시장 들르기", done: false }]);
    d = toggleMyTodo(d, "2026-12-21", "a");
    expect(d["2026-12-21"][0].done).toBe(true);
    d = removeMyTodo(d, "2026-12-21", "a");
    expect(d["2026-12-21"]).toBeUndefined();
  });
  it("빈 글·하루 최대 개수는 거절, 60자까지", () => {
    expect(addMyTodo({}, "2026-12-21", "   ", "a")).toBeNull();
    const full = { "2026-12-21": Array.from({ length: MYTODO_DAY_MAX }, (_, i) => ({ id: `${i}`, text: `${i}`, done: false })) };
    expect(addMyTodo(full, "2026-12-21", "하나 더", "x")).toBeNull();
    expect(cleanTodoText("가".repeat(80))!.length).toBe(60);
  });
  it("어제 못 한 일 가져오기(월말·연말 넘어서도)", () => {
    const d = { "2026-12-31": [{ id: "1", text: "빨래", done: false }, { id: "2", text: "장보기", done: true }] };
    expect(leftovers(d, "2027-01-01").map((x) => x.text)).toEqual(["빨래"]);
    const n = carryOver(d, "2027-01-01", (i) => `n${i}`);
    expect(n["2027-01-01"]).toEqual([{ id: "n0", text: "빨래", done: false }]);
    expect(n["2026-12-31"].map((x) => x.id)).toEqual(["2"]);
    expect(leftovers(n, "2027-01-01")).toEqual([]);
  });
  it("14일 지난 날은 지우고, 깨진 저장값은 빈 목록", () => {
    const d = pruneMyTodo({ "2026-12-01": [{ id: "1", text: "a", done: false }], "2026-12-20": [{ id: "2", text: "b", done: false }] }, "2026-12-21");
    expect(Object.keys(d)).toEqual(["2026-12-20"]);
    expect(parseMyTodo("{oops")).toEqual({});
    expect(parseMyTodo(JSON.stringify({ "2026-12-21": [{ id: 1 }], bad: [] }))).toEqual({ "2026-12-21": [] });
  });
});
