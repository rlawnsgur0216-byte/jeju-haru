import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { AppFrame } from "@/components/AppFrame";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "제주 ᄒᆞ루", template: "%s · 제주 ᄒᆞ루" },
  description: "제주에 머무는 사람을 위한 오늘의 날씨·바람, 쓰레기 배출, 오일장 안내",
  applicationName: "제주 ᄒᆞ루",
  appleWebApp: { capable: true, title: "제주 ᄒᆞ루", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#F5F3EE",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={inter.variable}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-r8 focus:bg-bg-raised focus:px-3 focus:py-2">
          본문으로 건너뛰기
        </a>
        <AppFrame>{children}</AppFrame>
      </body>
    </html>
  );
}
