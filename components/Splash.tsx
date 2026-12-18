"use client";
import { useEffect, useState } from "react";
import { LogoMark } from "./Logo";

/**
 * 앱을 처음 열 때 1초 정도 보이는 시작 화면.
 * 서버 HTML에 같이 들어가 바로 보이고, CSS 애니메이션으로 사라져요(스크립트가 늦어도 멈추지 않음).
 * 사라진 뒤에는 화면에서 빼요. 터치는 막지 않아요.
 */
export function Splash() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGone(true), 1100);
    return () => clearTimeout(t);
  }, []);
  if (gone) return null;
  return (
    <div aria-hidden className="splash pointer-events-none fixed inset-0 z-[60] flex flex-col items-center justify-center bg-deep">
      <div className="splash-title flex flex-col items-center">
        <LogoMark size={112} />
        <p className="mt-4 font-hangul-old text-title-l text-on-deep">제주 ᄒᆞ루</p>
        <p className="mt-0.5 font-num text-label tracking-[0.2em] text-gold">JEJU HARU</p>
      </div>
    </div>
  );
}
