"use client";
import { useNow } from "@/components/hooks";
import { kst, formatMonthDay, dayOfWeek, WEEKDAYS, parseYmd } from "@/lib/date";
import { marketById, upcomingDates } from "@/lib/markets";
import { Chip, Skeleton } from "@/components/ui";

export function UpcomingDates({ id }: { id: string }) {
  const now = useNow();
  const m = marketById(id)!;
  if (!now) return <Skeleton className="mt-3 h-8" />;
  const today = kst(now).ymd;
  const dates = upcomingDates(m, today, 6);
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {dates.map((d) => (
        <li key={d}>
          <Chip tone={d === today ? "citrus" : parseYmd(d).day === 31 ? "warn" : "sea"}>
            {d === today ? "오늘 " : ""}
            {formatMonthDay(d)}({WEEKDAYS[dayOfWeek(d)]}){parseYmd(d).day === 31 ? " 확인 필요" : ""}
          </Chip>
        </li>
      ))}
    </ul>
  );
}
