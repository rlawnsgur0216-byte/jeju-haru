"use client";
// 바다·하늘 자료 화면 조각: 특보 띠, 날씨 카드 안 한 줄, 오늘 바다 카드, 주간 날짜 상세 줄.
import { useState } from "react";
import { AlertTriangle, ChevronDown, ExternalLink, Ship, Sunrise, Sunset, Waves } from "lucide-react";
import conf from "@/data/sea-stations.json";
import { formatClock, formatMonthDay, kst } from "@/lib/date";
import { windFeel } from "@/lib/wind";
import type { AirGrade, FerryIsland, Part, SeaPayload, SunDay, TideDay } from "@/lib/sea/types";
import { Card, Chip, DemoChip, type Tone } from "./ui";

type SeaState = { status: "loading" | "ok" | "stale" | "error"; data: SeaPayload | null; error: string | null };

const when = (iso: string | null) => {
  if (!iso) return null;
  const k = kst(new Date(iso));
  return `${formatMonthDay(k.ymd)} ${formatClock(k.hour, k.minute)}`;
};

// ---------- 특보 띠 (특보가 있을 때만) ----------

export function WarningBanner({ sea }: { sea: SeaState }) {
  const p = sea.data?.warnings;
  const items = p?.data?.items ?? [];
  if (!p || !items.length) return null;
  const severe = items.some((w) => w.level === "경보");
  const mountain = items.some((w) => conf.mountain.kinds.includes(w.kind));
  const names = [...new Set(items.map((w) => w.name))].join(" · ");
  const areas = [...new Set(items.flatMap((w) => w.areas))].join(", ");
  return (
    <section
      aria-labelledby="warn-title"
      role="status"
      className={`rounded-r20 px-4 pt-3 ${mountain ? "pb-1" : "pb-3"} ${severe ? "bg-risk text-on-brand" : "border border-risk/30 bg-risk-soft text-ink-primary"}`}
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle size={20} strokeWidth={1.75} className={`mt-0.5 shrink-0 ${severe ? "" : "text-risk"}`} aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id="warn-title" className="flex flex-wrap items-center gap-x-2 text-body font-semibold">
            {names} 발효 중{p.status === "demo" && <DemoChip label="데모 특보" />}
          </h2>
          <p className={`truncate text-caption ${severe ? "" : "text-ink-secondary"}`} title={areas}>
            {areas} · 기상청{p.status === "stale" ? " · 이전 자료" : ""}
          </p>
          {mountain && (
            <a href={conf.mountain.hallasan_url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1 text-caption font-medium underline">
              한라산·산간도로 통제 가능 · 공식 안내 보기 <ExternalLink size={12} strokeWidth={1.75} aria-hidden />
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

// ---------- 날씨 카드 안: 바람 체감 + 미세먼지 + 해 ----------

const AIR_DOT: Record<AirGrade, string> = { 좋음: "bg-ok", 보통: "bg-sea", 나쁨: "bg-citrus", 매우나쁨: "bg-risk" };

/** 날씨 카드 아래쪽: 지금 바람을 사람이 느끼는 말로 */
export function WindFeelLine({ wind }: { wind: number | null }) {
  const f = windFeel(wind);
  if (!f) return null;
  return (
    <p className="mt-1 text-caption text-on-deep">
      <span className="font-num font-semibold">바람 {Math.round(wind!)}m/s</span> · {f.feel}
      {f.impact && <span className="mt-0.5 block font-medium text-citrus">{f.impact}</span>}
    </p>
  );
}

/** 날씨 카드 오른쪽(큰 기온 옆): 미세먼지, 일출·일몰 */
export function SkyFacts({ sea }: { sea: SeaState }) {
  if (sea.status === "loading") return <span className="skeleton h-9 w-28 rounded-r8 opacity-40" aria-hidden />;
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
          </>
        ) : (
          "미세먼지 정보 없음"
        )}
      </li>
      <li className="inline-flex items-center gap-1 font-num">
        {sun?.sunrise ? (
          <>
            <Sunrise size={14} strokeWidth={1.75} aria-label="일출" /> {sun.sunrise}
            <Sunset size={14} strokeWidth={1.75} className="ml-1" aria-label="일몰" /> {sun.sunset}
            {sea.data?.sun.status === "demo" && <span className="font-sans font-semibold text-citrus">데모</span>}
          </>
        ) : (
          "해 시각 정보 없음"
        )}
      </li>
    </ul>
  );
}

// ---------- 오늘 바다 카드: 섬 배편 + 물때 ----------

const FERRY_TONE: Record<FerryIsland["summary"], Tone> = { ok: "ok", partial: "warn", blocked: "risk", none: "neutral" };
const FERRY_LABEL: Record<FerryIsland["summary"], string> = { ok: "운항", partial: "일부 통제", blocked: "통제", none: "자료 없음" };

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

export function SeaCard({ sea, onRetry }: { sea: SeaState; onRetry: () => void }) {
  const [open, setOpen] = useState(false);
  if (sea.status === "loading") return <div className="skeleton h-[148px] rounded-r20" aria-busy="true" aria-label="바다 정보 불러오는 중" />;
  if (sea.status === "error" || !sea.data) {
    return (
      <Card className="px-4 py-4" aria-labelledby="sea-title">
        <h2 id="sea-title" className="flex items-center gap-2 text-heading">
          <Waves size={20} strokeWidth={1.75} className="text-sea" aria-hidden /> 오늘 바다
        </h2>
        <p role="alert" className="mt-2 text-caption text-ink-secondary">{sea.error ?? "바다 정보를 불러오지 못했어요."}</p>
        <button type="button" onClick={onRetry} className="mt-1 inline-flex min-h-11 items-center text-caption font-medium text-sea">다시 시도</button>
      </Card>
    );
  }
  const { ferry, tide } = sea.data;
  const islands = ferry.data?.islands ?? [];
  const t = tideText(tide.data?.days[0]);
  // 풍랑·태풍 특보가 있으면 배편 자료가 없어도 통제 가능성을 먼저 알린다
  const seaWarn = (sea.data.warnings.data?.items ?? []).find((w) => w.kind === "풍랑" || w.kind === "태풍");
  const noFerry = seaWarn ? `${seaWarn.name} 중이라 통제될 수 있어요 · 운항 정보 연결 안 됨` : "운항 정보를 지금 받을 수 없어요";
  const ferryLine = islands.map((i) => `${i.name} ${FERRY_LABEL[i.summary]}${i.summary !== "ok" && i.reason ? `(${i.reason})` : ""}`).join(" · ");
  return (
    <Card className="px-2 pt-4 pb-2" aria-labelledby="sea-title">
      <div className="flex items-center justify-between px-2">
        <h2 id="sea-title" className="flex items-center gap-2 text-heading">
          <Waves size={20} strokeWidth={1.75} className="text-sea" aria-hidden /> 오늘 바다
        </h2>
        {sea.status === "stale" && <Chip tone="warn">이전 자료</Chip>}
      </div>

      {/* 섬 배편 */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="ferry-detail"
        className="mt-1 flex w-full items-center gap-3 rounded-r16 px-2 py-2.5 text-left hover:bg-bg-base"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-r12 bg-sea-soft text-sea" aria-hidden>
          <Ship size={20} strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-body font-medium">섬 배편 <PartNote p={ferry} /></span>
          <span className="block truncate text-caption text-ink-secondary">{ferry.data ? ferryLine || "오늘 자료가 없어요" : noFerry}</span>
        </span>
        <ChevronDown size={20} strokeWidth={1.75} className={`shrink-0 text-ink-secondary transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div id="ferry-detail" className="mx-2 mb-2 rounded-r16 bg-bg-base px-3 py-2.5">
          {islands.length === 0 && (
            <p className="text-caption text-ink-secondary">
              {ferry.data ? "오늘 우도·가파도·마라도·비양도 배편 자료가 없어요." : "여객선 운항 정보 서버에 지금 연결되지 않아요. 잠시 뒤 다시 열어 보세요."}
              {seaWarn ? ` ${seaWarn.name}가 발효 중이라 배가 통제될 수 있어요.` : ""}
            </p>
          )}
          <ul className="space-y-1.5">
            {islands.map((i) => (
              <li key={i.id} className="text-caption">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink-primary">{i.name}</span>
                  <Chip tone={FERRY_TONE[i.summary]}>{FERRY_LABEL[i.summary]}</Chip>
                </span>
                {i.reason && <span className="block text-ink-secondary">통제 사유: {i.reason}</span>}
                {i.sailings.length > 0 && (
                  <span className="block font-num text-ink-secondary">
                    {i.sailings.slice(0, 8).map((s) => `${s.time ?? "?"} ${s.blocked ? "통제" : s.status}`).join(" · ")}
                    {i.sailings.length > 8 ? " …" : ""}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-label text-ink-secondary">
            출발 전 터미널(선사)에 한 번 더 확인하세요. {ferry.source.name}
            {ferry.fetchedAt ? ` · ${when(ferry.fetchedAt)} 받음` : ""}
            {ferry.status === "demo" ? " · 데모라 실제 운항이 아니에요" : ""}
          </p>
        </div>
      )}

      {/* 물때 */}
      <div className="flex items-center gap-3 px-2 py-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-r12 bg-sea-soft text-sea" aria-hidden>
          <Waves size={20} strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-body font-medium">
            물때 <span className="text-caption font-normal text-ink-secondary">{tide.data?.station ?? ""} 기준</span> <PartNote p={tide} />
          </span>
          {t ? (
            <span className="block font-num text-caption text-ink-secondary">
              만조 {t.highs} · 간조 {t.lows}
            </span>
          ) : (
            <span className="block text-caption text-ink-secondary">{tide.notice ?? "오늘 물때 자료가 없어요"}</span>
          )}
        </span>
      </div>
    </Card>
  );
}

// ---------- 주간 날짜 상세 줄 ----------

export function SunRow({ day, part }: { day: SunDay | undefined; part: Part<SunDay[]> | undefined }) {
  return (
    <div className="flex items-center gap-3 py-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-r12 bg-sea-soft text-sea" aria-hidden>
        <Sunrise size={20} strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-num text-body font-medium">{day?.sunrise ? `일출 ${day.sunrise} · 일몰 ${day.sunset ?? "–"}` : "해 시각 정보 없음"}</p>
        <p className="text-caption text-ink-secondary">{part?.status === "error" ? "불러오지 못했어요" : "동네 대표 지점 기준"}</p>
      </div>
      <PartNote p={part} />
    </div>
  );
}

export function TideRow({ day, part }: { day: TideDay | undefined; part: Part<{ station: string }> | undefined }) {
  const t = tideText(day);
  return (
    <div className="flex items-center gap-3 py-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-r12 bg-sea-soft text-sea" aria-hidden>
        <Waves size={20} strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-num text-body font-medium">{t ? `만조 ${t.highs}` : "물때 정보 없음"}</p>
        <p className="font-num text-caption text-ink-secondary">{t ? `간조 ${t.lows} · ${part?.data?.station ?? ""} 기준` : part?.status === "error" ? "불러오지 못했어요" : "예보 범위 밖이에요"}</p>
      </div>
      <PartNote p={part} />
    </div>
  );
}
