import { ImageResponse } from "next/og";

/** 앱 아이콘: brand-deep 바탕 + 감귤색 해 + 바다 물결(선). 텍스트 없이 도형만. */
export function appIcon(size: number, maskable = false) {
  const pad = maskable ? size * 0.2 : 0;
  const inner = size - pad * 2;
  const r = maskable ? 0 : size * 0.22;
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: "#0C2A33", borderRadius: r }}>
        <div style={{ width: inner, height: inner, position: "relative", display: "flex" }}>
          <div style={{ position: "absolute", left: inner * 0.3, top: inner * 0.2, width: inner * 0.4, height: inner * 0.4, borderRadius: inner, background: "#E8630A" }} />
          <div style={{ position: "absolute", left: inner * 0.18, top: inner * 0.66, width: inner * 0.64, height: inner * 0.06, borderRadius: inner, background: "#F4F1EA" }} />
          <div style={{ position: "absolute", left: inner * 0.28, top: inner * 0.77, width: inner * 0.44, height: inner * 0.06, borderRadius: inner, background: "#9DB4BB" }} />
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
