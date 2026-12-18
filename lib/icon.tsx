import { ImageResponse } from "next/og";
import { appIconSvg } from "@/components/Logo";

/** 앱 아이콘: 감귤 오렌지 바탕 + 크림 원 안의 귤·해·바다 마크(components/Logo.tsx와 같은 도형). 텍스트 없이 도형만. */
export function appIcon(size: number, maskable = false) {
  const src = `data:image/svg+xml;base64,${Buffer.from(appIconSvg(maskable)).toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: "flex" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse 안에서는 img만 쓸 수 있다 */}
        <img src={src} width={size} height={size} alt="" />
      </div>
    ),
    { width: size, height: size },
  );
}
