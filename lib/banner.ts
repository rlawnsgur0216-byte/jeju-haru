// 홈 상단 공지 배너: data/notices.json에서 banner:true인 항목만. 배출 규칙 변경 같은 중요한 공지에 쓴다.
// 닫으면 그 공지 id를 이 기기(localStorage)에 적어 두고 다시 보여 주지 않는다.
import { toValidYmd, type Ymd } from "./date";

export const DISMISS_KEY = "jh.notices.dismissed";

export interface BannerNotice {
  id: string;
  date: string;
  title: string;
  body: string;
  href?: string;
  source_url?: string;
  last_verified?: string;
  verified?: boolean;
  /** true면 홈 맨 위 배너로도 보여 준다 */
  banner?: boolean;
  /** 이 날까지만 배너로(없으면 닫을 때까지) */
  banner_until?: string;
}

/** 오늘 보여 줄 배너(최신 순, 최대 2개) */
export function activeBanners(items: BannerNotice[], today: Ymd, dismissed: string[]): BannerNotice[] {
  return items
    .filter((n) => n.banner === true && typeof n.id === "string" && typeof n.title === "string")
    .filter((n) => {
      const from = toValidYmd(n.date);
      const until = n.banner_until ? toValidYmd(n.banner_until) : null;
      if (n.banner_until && !until) return false; // 날짜가 틀리면 보여 주지 않는다
      return (!from || from <= today) && (!until || until >= today);
    })
    .filter((n) => !dismissed.includes(n.id))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 2);
}

export function parseDismissed(raw: string | null): string[] {
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(-100) : [];
  } catch {
    return [];
  }
}
