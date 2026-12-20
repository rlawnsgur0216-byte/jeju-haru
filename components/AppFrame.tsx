"use client";
import { useEffect, type ReactNode } from "react";
import { WifiOff } from "lucide-react";
import { TabBar } from "./TabBar";
import { SearchFab, SearchFabSpacer } from "./SearchFab";
import { PlaceProvider } from "./PlaceProvider";
import { useOnline } from "./hooks";
import { Splash } from "./Splash";
import { useTrackMoves } from "./BackLink";
import { PushSync } from "./PushSettings";

function OfflineBar() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="sticky top-0 z-30 flex items-center gap-2 bg-deep px-5 py-2 text-caption text-on-deep">
      <WifiOff size={16} strokeWidth={1.75} aria-hidden /> 오프라인이에요. 마지막으로 받은 자료를 보여 드려요.
    </div>
  );
}

function DesktopIntro() {
  return (
    <aside className="fixed top-0 left-0 hidden h-dvh w-[calc(50%-215px)] items-center justify-end pr-16 lg:flex">
      <div className="max-w-sm">
        <p className="text-caption font-medium text-sea">제주에 머무는 동안, 매일 아침</p>
        <h2 className="mt-1 font-hangul-old text-title-l">제주하루</h2>
        <p className="mt-3 text-body text-ink-secondary">
          오늘 바람이 어떤지, 어떤 쓰레기를 낼 수 있는지, 어느 오일장이 열리는지 한 화면에서 봐요. 모르는 건 물어보기에서 Agent에게 물어보세요.
        </p>
        <div className="mt-6 rounded-r20 border border-line bg-bg-raised p-5">
          <h3 className="text-heading">폰 홈 화면에 추가하는 법</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-caption text-ink-secondary">
            <li>폰에서 이 주소를 열어요.</li>
            <li>아이폰(Safari): 공유 버튼 → “홈 화면에 추가”.</li>
            <li>안드로이드(Chrome): 오른쪽 위 ⋮ → “홈 화면에 추가” 또는 “앱 설치”.</li>
            <li>홈 화면의 “제주하루” 아이콘으로 앱처럼 열려요.</li>
          </ol>
        </div>
      </div>
    </aside>
  );
}

export function AppFrame({ children }: { children: ReactNode }) {
  useTrackMoves();
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("[sw] 등록 실패:", e instanceof Error ? e.message : e));
    }
  }, []);

  return (
    <PlaceProvider>
      <Splash />
      <DesktopIntro />
      <div className="relative mx-auto min-h-dvh w-full max-w-[430px] bg-bg-base lg:border-x lg:border-line">
        <OfflineBar />
        <PushSync />
        {children}
        <SearchFabSpacer />
      </div>
      <SearchFab />
      <TabBar />
    </PlaceProvider>
  );
}
