"use client";
// 바다·하늘 자료 화면 조각: 특보 띠, 날씨 카드 안 한 줄, 오늘 바다 카드, 주간 날짜 상세 줄.
import { useState, type ReactNode } from "react";
import { AlertTriangle, ChevronDown, ExternalLink, Sunrise, Sunset, Waves } from "lucide-react";
import conf from "@/data/sea-stations.json";
import { describeWind, windBasisText } from "@/lib/wind";
import { kst } from "@/lib/date";
import { prelimSummary } from "@/lib/todo";
import type { AirGrade, Part, SeaPayload, TideDay } from "@/lib/sea/types";
import { Card, Chip, DemoChip, LoadingBlock, RefreshButton, SpinRing } from "./ui";

type SeaState = { status: "loading" | "ok" | "stale" | "error"; data: SeaPayload | null; error: string | null; refreshing?: boolean };

// ---------- 특보 띠 (특보가 있을 때만) ----------

/**
 * 홈 맨 위: 발효 중인 기상특보만 붉은 테두리 카드로. 예비특보는 테두리 없는 작은 한 줄로 낮춘다.
 * 둘 다 없으면 아무것도 그리지 않아 날씨 카드가 맨 위로 온다.
 */
export function WarningBanner({ sea, now }: { sea: SeaState; now?: Date | null }) {
  const p = sea.data?.warnings;
  const items = p?.data?.items ?? [];
  const pre = prelimSummary(p?.data?.preliminary ?? [], kst(now ?? new Date()).ymd);
  if (!p || (!items.length && !pre.length)) return null;
  const severe = items.some((w) => w.level === "경보");
  const mountain = items.some((w) => conf.mountain.kinds.includes(w.kind));
  const names = [...new Set(items.map((w) => w.name))].join(" · ");
  const areas = [...new Set(items.flatMap((w) => w.areas))].join(", ");
  const src = `기상청${p.status === "stale" ? " · 이전 자료" : ""}`;
  return <WarningBannerView items={items} pre={pre} severe={severe} mountain={mountain} names={names} areas={areas} src={src} demo={p.status === "demo"} />;
}

function WarningBannerView({ items, pre, severe, mountain, names, areas, src, demo }: { items: { name: string; areas: string[] }[]; pre: string[]; severe: boolean; mountain: boolean; names: string; areas: string; src: string; demo: boolean }) {
  // 지역이 길면 한 줄로 자르고, "전체 보기"로 특보별 지역을 모두 펼친다
  const [open, setOpen] = useState(false);
  const muted = severe ? "" : "text-ink-secondary";
  return (
    <div className="flex flex-col gap-1.5">
      {items.length > 0 && (
        <section
          aria-labelledby="warn-title"
          role="status"
          className={`rounded-r20 border-2 border-citrus px-3.5 pt-2 pb-0.5 ${severe ? "bg-risk text-on-brand" : "bg-bg-raised text-ink-primary"}`}
        >
          <div className="flex items-start gap-2">
            <AlertTriangle size={18} strokeWidth={1.75} className={`mt-0.5 shrink-0 ${severe ? "" : "text-risk"}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <h2 id="warn-title" className="flex flex-wrap items-center gap-x-2 break-keep text-label font-semibold">
                  {names} 발효 중
                  {demo && <DemoChip label="데모 특보" />}
                </h2>
                <span className={`shrink-0 text-label ${severe ? "" : "text-ink-secondary"}`}>{src}</span>
              </div>
              {open ? (
                <ul id="warn-areas" className={`mt-0.5 space-y-0.5 break-keep text-caption ${muted}`}>
                  {items.map((w, i) => (
                    <li key={i}>
                      <b className="font-semibold">{w.name}</b> · {w.areas.join(", ")}
                    </li>
                  ))}
                  {mountain && <li>한라산 탐방로·산간도로(1100도로·5·16도로)가 통제될 수 있어요.</li>}
                </ul>
              ) : (
                <p id="warn-areas" className={`truncate text-caption ${muted}`}>
                  {areas}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-4">
                <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="warn-areas" className="flex min-h-11 items-center gap-1 text-caption font-medium">
                  {open ? "접기" : "전체 보기"}
                  <ChevronDown size={14} strokeWidth={1.75} className={`motion-safe:transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
                </button>
                {mountain && (
                  <a href={conf.mountain.hallasan_url} target="_blank" rel="noopener noreferrer" aria-label="한라산·산간도로 통제 공식 안내 보기(새 창)" className="flex min-h-11 items-center gap-1 text-caption font-medium underline">
                    공식 안내 보기 <ExternalLink size={12} strokeWidth={1.75} aria-hidden />
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      )}
      {pre.length > 0 && (
        <p className="flex items-start gap-1.5 px-1 text-caption text-ink-secondary">
          <AlertTriangle size={14} strokeWidth={1.75} className="mt-0.5 shrink-0 text-warn" aria-hidden />
          <span className="min-w-0 break-keep">
            {pre.join(" / ")}
            {!items.length && <span> · {src}</span>}
            {!items.length && demo && <DemoChip label="데모 특보" />}
          </span>
        </p>
      )}
    </div>
  );
}

// ---------- 날씨 카드 안: 바람 체감 + 미세먼지 + 해 ----------

const AIR_DOT: Record<AirGrade, string> = { 좋음: "bg-sea", 보통: "bg-gold", 나쁨: "bg-citrus", 매우나쁨: "bg-risk" };

/** 날씨 카드 아래쪽: 풍속은 기준을 글자로 밝히고("지금 2.5m/s · 오늘 남은 시간 최대 4.8m/s"), 느낌은 남은 시간 최대 풍속으로 */
export function WindFeelLine({ now, restMax, maxAt }: { now: number | null; restMax: number | null; maxAt?: string | null }) {
  const basis = windBasisText(now, restMax, maxAt);
  const f = describeWind(restMax ?? now);
  if (!basis || !f) return null;
  return (
    <p className="mt-1 text-caption text-on-deep">
      <span className="font-num font-semibold">바람 {basis}</span>
      <span className="block">{restMax != null ? "가장 셀 때 " : ""}{f.feel}</span>
      {f.impact && <span className="mt-0.5 block font-medium text-citrus">{f.impact}</span>}
    </p>
  );
}

/** 날씨 카드 오른쪽(큰 기온 옆): 미세먼지, 일출·일몰 */
export function SkyFacts({ sea }: { sea: SeaState }) {
  if (sea.status === "loading")
    return (
      <span role="status" className="inline-flex items-center gap-1.5 text-label text-on-deep-muted">
        <SpinRing size={14} tone="deep" /> 미세먼지·일출 불러오는 중
      </span>
    );
  const air = sea.data?.air;
  const sun = sea.data?.sun?.data?.[0];
  return (
    <ul className="flex flex-col items-end gap-0.5 text-label text-on-deep-muted" aria-label="미세먼지와 해 뜨고 지는 시각">
      <li className="inline-flex items-center gap-1.5">
        {air?.data?.worst ? (
          <>
            <span className={`h-2 w-2 rounded-full ${AIR_DOT[air.data.worst]}`} aria-hidden />
            미세먼지 {air.data.worst}
            {air.status === "demo" && <span className="font-semibold text-citrus">데모</span>}
            {air.status === "stale" && <span className="text-on-deep-muted">(이전 자료)</span>}
          </>
        ) : air?.status === "error" ? (
          "미세먼지 잠시 못 불러왔어요"
        ) : (
          "미세먼지 정보 없음"
        )}
      </li>
      {sun?.sunrise ? (
        <>
          <li className="inline-flex items-center gap-1 font-num whitespace-nowrap">
            <Sunrise size={14} strokeWidth={1.75} aria-hidden />
            일출 {sun.sunrise}
            {sea.data?.sun.status === "demo" && <span className="font-sans font-semibold text-citrus">데모</span>}
          </li>
          <li className="inline-flex items-center gap-1 font-num whitespace-nowrap">
            <Sunset size={14} strokeWidth={1.75} aria-hidden />
            일몰 {sun.sunset}
          </li>
        </>
      ) : (
        <li>해 시각 정보 없음</li>
      )}
    </ul>
  );
}

// ---------- 오늘 바다 카드: 물때 ----------

function PartNote<T>({ p }: { p: Part<T> | undefined }) {
  if (!p) return null;
  if (p.status === "demo") return <DemoChip />;
  if (p.status === "stale") return <Chip tone="warn">이전 자료</Chip>;
  if (p.status === "error") return <Chip tone="risk">불러오기 실패</Chip>;
  return p.verified ? null : <Chip tone="warn">확인 필요</Chip>;
}

export function tideText(day: TideDay | undefined) {
  if (!day || !day.events.length) return null;
  const highs = day.events.filter((e) => e.type === "high").map((e) => e.time);
  const lows = day.events.filter((e) => e.type === "low").map((e) => e.time);
  return { highs: highs.join(" · ") || "–", lows: lows.join(" · ") || "–" };
}

/** children: 제목(물때) 아래에 붙는 근처 바다 장소(해변·해안도로). 물때를 못 받아도 장소는 보인다 */
export function SeaCard({ sea, onRetry, children }: { sea: SeaState; onRetry: () => void; children?: ReactNode }) {
  if (sea.status === "loading") return <LoadingBlock label="오늘 바다 정보 불러오는 중…" className="h-[100px] rounded-r20" />;
  if (sea.status === "error" || !sea.data) {
    return (
      <Card className="px-4 py-4" aria-labelledby="sea-title">
        <h2 id="sea-title" className="flex items-center gap-2 text-heading">
          <Waves size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 오늘 바다
        </h2>
        <p role="alert" className="mt-2 text-caption text-ink-secondary">{sea.error ?? "바다 정보를 불러오지 못했어요."}</p>
        <button type="button" onClick={onRetry} className="mt-1 inline-flex min-h-11 items-center text-caption font-medium text-sea">다시 시도</button>
        {children}
      </Card>
    );
  }
  const { tide } = sea.data;
  const t = tideText(tide.data?.days[0]);
  return (
    <Card className="px-2 pt-4 pb-2" aria-labelledby="sea-title">
      {/* 제목 오른쪽 빈 곳에 물때: 만조·간조 두 줄(줄바꿈으로 잘리지 않게) */}
      <div className="flex items-start justify-between gap-2 px-2">
        <div className="min-w-0">
          <h2 id="sea-title" className="flex items-center gap-2 text-heading">
            <Waves size={20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 오늘 바다
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-1 break-keep text-label text-ink-secondary">
            물때 · {tide.data?.station ?? "제주"} 기준 <PartNote p={tide} />
            {sea.status === "stale" && <Chip tone="warn">이전 자료</Chip>}
          </p>
        </div>
        <div className="-mr-2 flex shrink-0 items-center">
          {t ? (
            <p className="text-right font-num text-caption leading-snug whitespace-nowrap text-ink-primary" aria-label={`물때 만조 ${t.highs}, 간조 ${t.lows}`}>
              <span className="block">
                <span className="font-sans text-ink-secondary">만조</span> {t.highs}
              </span>
              <span className="block">
                <span className="font-sans text-ink-secondary">간조</span> {t.lows}
              </span>
            </p>
          ) : (
            <p className="max-w-36 text-right text-caption text-ink-secondary">{tide.notice ?? "오늘 물때 자료가 없어요"}</p>
          )}
          <RefreshButton label="물때" busy={sea.refreshing} onClick={onRetry} className="shrink-0" />
        </div>
      </div>

      {children && <div className="mt-1 px-2">{children}</div>}
    </Card>
  );
}
