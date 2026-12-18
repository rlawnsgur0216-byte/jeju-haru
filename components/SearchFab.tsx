"use client";
// 떠 있는 돋보기 버튼: 누르면 검색 화면(/search: 장소·클린하우스·오일장·행사 찾기 + AI에게 묻기).
// 끌어서 원하는 곳으로 옮길 수 있고, 놓은 자리는 이 기기에만 기억한다(위치 정보 아님, 화면 좌표).
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

const KEY = "jh.searchFab";
const SIZE = 64; // 누르는 칸(렌즈 52px + 오른쪽 아래 손잡이)
const LENS = 52;
const MARGIN = 12;
const TABBAR = 84;
const HIDE_ON = ["/search", "/ask", "/map", "/offline"];

type Pos = { x: number; y: number };

function clamp(p: Pos): Pos {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return {
    x: Math.min(Math.max(MARGIN, p.x), w - SIZE - MARGIN),
    y: Math.min(Math.max(MARGIN + 40, p.y), h - SIZE - TABBAR - MARGIN),
  };
}

/** 기본 자리: 화면 오른쪽 아래, 탭바 바로 위(넓은 화면에서는 가운데 430px 앱 칸 안쪽) */
function defaultPos(): Pos {
  const w = window.innerWidth;
  const right = w > 430 ? (w + 430) / 2 : w;
  return clamp({ x: right - SIZE - 16, y: window.innerHeight - TABBAR - SIZE - 20 });
}

/** 떠 있는 버튼이 화면 맨 아래 글·링크를 가리지 않게, 버튼이 보이는 화면 끝에 버튼 높이만큼 빈 자리를 더 둔다 */
export function SearchFabSpacer() {
  const path = usePathname();
  if (HIDE_ON.some((h) => path.startsWith(h))) return null;
  return <div aria-hidden style={{ height: SIZE + 24 }} />;
}

export function SearchFab() {
  const path = usePathname();
  const router = useRouter();
  const [pos, setPos] = useState<Pos | null>(null);
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);
  const btn = useRef<HTMLButtonElement>(null);
  // 아래로 스크롤하는 동안은 숨겨 글·링크를 가리지 않고, 위로 올리면 다시 보인다(좁은 화면 320px 대응)
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const d = y - last;
      if (Math.abs(d) < 8) return;
      if (document.activeElement === btn.current) setTucked(false);
      else setTucked(d > 0 && y > 80);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => setTucked(false), [path]);

  useEffect(() => {
    let p: Pos | null = null;
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (saved && typeof saved.x === "number" && typeof saved.y === "number") p = clamp(saved);
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 브라우저 화면 크기를 알아야 자리를 정할 수 있다
    setPos(p ?? defaultPos());
    const onResize = () => setPos((q) => (q ? clamp(q) : q));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  if (!pos || HIDE_ON.some((h) => path.startsWith(h))) return null;

  return (
    <button
      type="button"
      aria-label="검색하거나 AI에게 물어보기"
      title="검색 · AI에게 물어보기 (끌어서 옮길 수 있어요)"
      ref={btn}
      className={`fixed z-40 touch-none rounded-full outline-offset-2 select-none motion-safe:transition-[opacity,transform] motion-safe:duration-200 active:scale-95 ${tucked ? "pointer-events-none translate-y-6 opacity-0" : "opacity-100"}`}
      style={{ left: pos.x, top: pos.y, width: SIZE, height: SIZE }}
      onFocus={() => setTucked(false)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        justDragged.current = false;
        drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, sx: e.clientX, sy: e.clientY, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 8) return;
        d.moved = true;
        setPos(clamp({ x: e.clientX - d.dx, y: e.clientY - d.dy }));
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (!d?.moved) return;
        justDragged.current = true; // 바로 뒤따르는 click은 무시
        try {
          localStorage.setItem(KEY, JSON.stringify(pos));
        } catch {}
      }}
      onPointerCancel={() => (drag.current = null)}
      onClick={() => {
        if (justDragged.current) {
          justDragged.current = false;
          return;
        }
        router.push("/search");
      }}
    >
      {/* 돋보기 든 하르방(브랜드 시안 그림, 배경 투명). 끌 때 그림만 따로 끌리지 않게 draggable 끔 */}
      {/* eslint-disable-next-line @next/next/no-img-element -- 작은 고정 그림 하나 */}
      {/* 돋보기 모양: 손잡이(오른쪽 아래로 45도) + 렌즈(감귤 테두리) 안에 하르방 */}
      <span aria-hidden className="pointer-events-none absolute rotate-45 rounded-full bg-deep" style={{ width: 22, height: 9, left: LENS - 13, top: LENS - 2 }} />
      <span aria-hidden className="pointer-events-none absolute top-0 left-0 flex items-end justify-center overflow-hidden rounded-full border-4 border-citrus bg-bg-raised shadow-float" style={{ width: LENS, height: LENS }}>
        <img src="/brand/harubang-search.webp" alt="" width={LENS - 8} height={LENS - 8} draggable={false} className="h-[calc(100%-2px)] w-auto object-contain" />
      </span>
    </button>
  );
}
