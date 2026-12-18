// 제주하루 로고 마크: 감귤 동그라미 안에 떠오르는 해와 바다 물결, 위에 잎 하나.
// 브랜드 시안(귤·해·바다)을 작은 크기에서도 보이게 단순화했다. 색은 다섯 브랜드 색만 쓴다.
// 같은 도형을 lib/icon.tsx(앱 아이콘 PNG)에서도 쓰므로 모양을 바꾸면 함께 바뀐다.

export const LOGO_COLORS = { tangerine: "#FF7B25", gold: "#FFB326", teal: "#165B65", basalt: "#2E383F", cream: "#FAF7F0" } as const;

/** 마크 도형(viewBox 0 0 100 100). onDark: 어두운 바탕 위(스플래시 등)에서 잎을 크림색으로 */
export function logoMarkPaths({ onDark = false, cream = LOGO_COLORS.cream }: { onDark?: boolean; cream?: string } = {}) {
  const c = LOGO_COLORS;
  return {
    leaf: { d: "M52 20 C53 11 60 5 70 5 C69 14 62 20 52 20 Z", fill: onDark ? cream : c.teal },
    stem: { d: "M50 23 C50 18 51 15 53 13", stroke: onDark ? cream : c.teal },
    body: { cx: 50, cy: 58, r: 37, fill: c.tangerine },
    sun: { cx: 50, cy: 60, r: 15, fill: c.gold },
    // 해를 가리는 크림 물결(땅·모래), 그 아래 틸 바다
    sand: { d: "M13 64 C24 57 34 57 44 62 C55 67 66 66 87 58 L87 100 L13 100 Z", fill: cream },
    sea: { d: "M13 73 C26 67 38 68 50 73 C62 78 74 77 87 70 L87 100 L13 100 Z", fill: c.teal },
  };
}

export function LogoMark({ size = 40, onDark = false, className = "", title }: { size?: number; onDark?: boolean; className?: string; title?: string }) {
  const p = logoMarkPaths({ onDark });
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <clipPath id="jh-logo-clip">
          <circle cx={p.body.cx} cy={p.body.cy} r={p.body.r} />
        </clipPath>
      </defs>
      <path d={p.stem.d} stroke={p.stem.stroke} strokeWidth={3} strokeLinecap="round" fill="none" />
      <path d={p.leaf.d} fill={p.leaf.fill} />
      <circle cx={p.body.cx} cy={p.body.cy} r={p.body.r} fill={p.body.fill} />
      <g clipPath="url(#jh-logo-clip)">
        <circle cx={p.sun.cx} cy={p.sun.cy} r={p.sun.r} fill={p.sun.fill} />
        <path d={p.sand.d} fill={p.sand.fill} />
        <path d={p.sea.d} fill={p.sea.fill} />
      </g>
    </svg>
  );
}

/** 앱 아이콘용 전체 SVG 문자열(바탕 포함). maskable이면 가장자리를 비워 안전 영역 안에 마크를 둔다 */
export function appIconSvg(maskable = false): string {
  const c = LOGO_COLORS;
  const p = logoMarkPaths();
  const scale = maskable ? 0.62 : 0.78;
  const off = (100 - 100 * scale) / 2;
  const r = maskable ? 0 : 22;
  // 오렌지 바탕 위에 크림 원을 두고 그 안에 마크(몸통은 크림 원과 겹치지 않게 오렌지 유지)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="${r}" fill="${c.tangerine}"/><g transform="translate(${off} ${off + 2}) scale(${scale})"><circle cx="50" cy="56" r="44" fill="${c.cream}"/><defs><clipPath id="k"><circle cx="${p.body.cx}" cy="${p.body.cy}" r="${p.body.r}"/></clipPath></defs><path d="${p.stem.d}" stroke="${c.teal}" stroke-width="3" stroke-linecap="round" fill="none"/><path d="${p.leaf.d}" fill="${c.teal}"/><circle cx="${p.body.cx}" cy="${p.body.cy}" r="${p.body.r}" fill="${c.tangerine}"/><g clip-path="url(#k)"><circle cx="${p.sun.cx}" cy="${p.sun.cy}" r="${p.sun.r}" fill="${c.gold}"/><path d="${p.sand.d}" fill="${c.cream}"/><path d="${p.sea.d}" fill="${c.teal}"/></g></g></svg>`;
}
