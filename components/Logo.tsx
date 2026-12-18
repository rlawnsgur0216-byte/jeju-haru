// 제주하루 로고: 브랜드 시안(Brand Identity & UI Design System)의 메인 로고와 앱 아이콘을 선으로 다시 그린 것.
// 감귤 동그라미 안에 떠오르는 해와 햇살, 오름 두 개, 그 사이로 흐르는 길, 아래 바다 물결 두 줄. 위에 꼭지와 잎.
// 시안 그대로 오름 하나는 초록, 물결 한 줄은 하늘색을 쓴다(로고 그림 안에서만. 화면 색은 다섯 브랜드 색 토큰).
// 같은 도형을 lib/icon.tsx(앱 아이콘 PNG)에서도 쓴다.

export const LOGO_COLORS = {
  tangerine: "#FF7B25",
  gold: "#FFB326",
  teal: "#165B65",
  basalt: "#2E383F",
  cream: "#FAF7F0",
  // 시안의 로고 그림에만 있는 색
  leaf: "#5E9E62",
  sky: "#4FA3C7",
  stem: "#8C5633",
} as const;

const C = LOGO_COLORS;
const CX = 50;
const CY = 57;
const R = 36;

/** 해 둘레 햇살(위쪽 반원에 다섯 줄) */
function rays(cx: number, cy: number, r0: number, r1: number) {
  return [-160, -125, -90, -55, -20].map((deg) => {
    const a = (deg * Math.PI) / 180;
    const f = (n: number) => Math.round(n * 10) / 10;
    return { x1: f(cx + r0 * Math.cos(a)), y1: f(cy + r0 * Math.sin(a)), x2: f(cx + r1 * Math.cos(a)), y2: f(cy + r1 * Math.sin(a)) };
  });
}

const P = {
  stem: "M49 23 C49 17 47 13 43 9",
  leaf: "M52 18 C54 9 62 4 72 5 C70 14 62 19 52 18 Z",
  hillLeft: "M8 72 C18 63 27 57 35 57 C44 57 52 64 60 73 L60 100 L8 100 Z",
  hillRight: "M44 72 C54 63 63 58 71 58 C79 58 86 61 93 65 L93 100 L44 100 Z",
  // 오름 윤곽선(위쪽 곡선만. 채운 도형에 선을 그으면 세로 끝선까지 보여서 따로 그림)
  hillLeftTop: "M8 72 C18 63 27 57 35 57 C44 57 52 64 60 73",
  hillRightTop: "M44 72 C54 63 63 58 71 58 C79 58 86 61 93 65",
  road: "M49 70 C57 71 63 72 61 76 C59 80 51 79 56 85",
  sandBand: "M6 77 C22 72 38 74 52 79 C66 84 80 82 94 75 L94 100 L6 100 Z",
  skyBand: "M6 80 C22 75 38 77 52 82 C66 87 80 85 94 78 L94 100 L6 100 Z",
  seaBand: "M6 87 C22 83 38 85 52 89 C66 93 80 92 94 86 L94 100 L6 100 Z",
};

/** 화면용 컬러 로고 마크 */
export function LogoMark({ size = 40, className = "", title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <clipPath id="jh-logo-clip">
          <circle cx={CX} cy={CY} r={R} />
        </clipPath>
      </defs>
      <path d={P.stem} stroke={C.stem} strokeWidth={3.2} strokeLinecap="round" fill="none" />
      <path d={P.leaf} fill={C.leaf} />
      <circle cx={CX} cy={CY} r={R} fill={C.tangerine} />
      <g clipPath="url(#jh-logo-clip)">
        {rays(50, 62, 15, 21).map((l, i) => (
          <line key={i} {...l} stroke={C.cream} strokeWidth={2.6} strokeLinecap="round" />
        ))}
        <circle cx={50} cy={62} r={11.5} fill={C.gold} stroke={C.cream} strokeWidth={2} />
        <path d={P.hillLeft} fill={C.leaf} />
        <path d={P.hillLeftTop} stroke={C.cream} strokeWidth={1.6} fill="none" />
        <path d={P.hillRight} fill={C.teal} />
        <path d={P.hillRightTop} stroke={C.cream} strokeWidth={1.6} fill="none" />
        <path d={P.road} stroke={C.cream} strokeWidth={3} strokeLinecap="round" fill="none" />
        <path d={P.sandBand} fill={C.cream} />
        <path d={P.skyBand} fill={C.sky} />
        <path d={P.seaBand} fill={C.teal} stroke={C.cream} strokeWidth={2} />
      </g>
    </svg>
  );
}

/** 앱 아이콘(시안의 APP ICON): 감귤 오렌지 바탕 + 크림 귤 모양 안에 해·오름·길·물결을 주황 선으로.
 *  maskable이면 둥근 모서리 없이, 안드로이드가 잘라도 남는 안쪽에 마크를 작게 둔다. */
export function appIconSvg(maskable = false): string {
  const r = maskable ? 0 : 22;
  const scale = maskable ? 0.66 : 0.84;
  const off = (100 - 100 * scale) / 2;
  const rayLines = rays(50, 62, 15, 21)
    .map((l) => `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke="${C.gold}" stroke-width="2.8" stroke-linecap="round"/>`)
    .join("");
  const o = C.tangerine;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="${r}" fill="${o}"/><g transform="translate(${off} ${off + 1}) scale(${scale})"><path d="${P.stem}" stroke="${C.cream}" stroke-width="4" stroke-linecap="round" fill="none"/><path d="${P.leaf}" fill="${C.cream}"/><circle cx="${CX}" cy="${CY}" r="${R}" fill="${C.cream}"/><defs><clipPath id="k"><circle cx="${CX}" cy="${CY}" r="${R}"/></clipPath></defs><g clip-path="url(#k)">${rayLines}<circle cx="50" cy="62" r="11.5" fill="${o}"/><path d="${P.hillLeft}" fill="${C.cream}"/><path d="${P.hillLeftTop}" stroke="${o}" stroke-width="2.2" fill="none"/><path d="${P.hillRight}" fill="${C.cream}"/><path d="${P.hillRightTop}" stroke="${o}" stroke-width="2.2" fill="none"/><path d="${P.road}" stroke="${o}" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="${P.sandBand}" fill="${C.cream}" stroke="${o}" stroke-width="2.2"/><path d="${P.skyBand}" fill="${C.cream}" stroke="${o}" stroke-width="2.2"/><path d="${P.seaBand}" fill="${C.cream}" stroke="${o}" stroke-width="2.2"/></g></g></svg>`;
}
