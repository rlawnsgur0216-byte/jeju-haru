import type { ReactNode, ComponentType, SVGProps } from "react";
import Link from "next/link";
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, RotateCw } from "lucide-react";

export type Tone = "ok" | "risk" | "warn" | "neutral" | "sea" | "citrus" | "gold";

const TONE: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  risk: "bg-risk-soft text-risk",
  warn: "bg-warn-soft text-warn",
  neutral: "bg-bg-sunken text-ink-secondary",
  sea: "bg-sea-soft text-sea",
  citrus: "bg-citrus-soft text-citrus-ink",
  gold: "bg-warn-soft text-ink-primary",
};

export function Chip({ tone = "neutral", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-label whitespace-nowrap ${TONE[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function VerifyChip({ verified }: { verified: boolean }) {
  return verified ? <Chip tone="ok">확인됨</Chip> : <Chip tone="warn">확인 필요</Chip>;
}

export function DemoChip({ label = "데모" }: { label?: string }) {
  return (
    <Chip tone="citrus" className="font-semibold">
      {label}
    </Chip>
  );
}

export function Card({ children, className = "", as: As = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article"; "aria-labelledby"?: string }) {
  return (
    <As className={`rounded-r20 border border-line bg-bg-raised ${className}`} {...rest}>
      {children}
    </As>
  );
}

type Icon = ComponentType<SVGProps<SVGSVGElement> & { size?: number; strokeWidth?: number }>;

export function IconTile({ icon: I, size = 44, tone = "sea", className = "" }: { icon: Icon; size?: 36 | 40 | 44; tone?: "sea" | "deep" | "sunken"; className?: string }) {
  const t = tone === "deep" ? "bg-deep text-on-deep" : tone === "sunken" ? "bg-bg-sunken text-ink-secondary" : "bg-sea-soft text-sea";
  const r = size === 36 ? "rounded-r8" : "rounded-r12";
  return (
    <span className={`flex shrink-0 items-center justify-center ${r} ${t} ${className}`} style={{ width: size, height: size }} aria-hidden>
      <I size={size === 36 ? 18 : 20} strokeWidth={1.75} />
    </span>
  );
}

export function CircleButton({ label, onClick, disabled, children }: { label: string; onClick?: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-bg-raised text-ink-primary transition-colors hover:bg-bg-sunken disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export function PrevNext({ onPrev, onNext, prevLabel, nextLabel, prevDisabled, nextDisabled }: { onPrev: () => void; onNext: () => void; prevLabel: string; nextLabel: string; prevDisabled?: boolean; nextDisabled?: boolean }) {
  return (
    <div className="flex gap-2">
      <CircleButton label={prevLabel} onClick={onPrev} disabled={prevDisabled}>
        <ChevronLeft size={20} strokeWidth={1.75} />
      </CircleButton>
      <CircleButton label={nextLabel} onClick={onNext} disabled={nextDisabled}>
        <ChevronRight size={20} strokeWidth={1.75} />
      </CircleButton>
    </div>
  );
}

export function PageHeader({ eyebrow, title, right }: { eyebrow: ReactNode; title: string; right?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 pt-5 pb-4">
      <div className="min-w-0">
        <p className="text-caption font-medium text-ink-secondary">{eyebrow}</p>
        <h1 className="text-title-l text-ink-primary">{title}</h1>
      </div>
      {right && <div className="shrink-0 pb-0.5">{right}</div>}
    </header>
  );
}

/** 되감기(새로고침) 버튼: 서버·지도에서 받는 자료를 다시 불러온다. 불러오는 동안 아이콘이 돈다. 터치 44px. */
export function RefreshButton({ onClick, busy = false, label, tone = "light", className = "" }: { onClick: () => void; busy?: boolean; label: string; tone?: "light" | "deep"; className?: string }) {
  const color = tone === "deep" ? "text-on-deep-muted hover:bg-on-deep/10 hover:text-on-deep" : "text-ink-secondary hover:bg-bg-base hover:text-sea";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label={busy ? `${label} 새로 불러오는 중` : `${label} 새로고침`}
      title={busy ? "불러오는 중…" : "새로고침"}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors disabled:cursor-wait ${color} ${className}`}
    >
      <RotateCw size={18} strokeWidth={1.75} className={busy ? "animate-spin" : ""} aria-hidden />
    </button>
  );
}

/** 돌아가는 동그라미 + 안내 글. tone="deep"은 어두운 카드 위에서 써요. */
export function Spinner({ label, tone = "light" }: { label: string; tone?: "light" | "deep" }) {
  const ring = tone === "deep" ? "border-on-deep/25 border-t-on-deep" : "border-line border-t-sea";
  const text = tone === "deep" ? "text-on-deep-muted" : "text-ink-secondary";
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3">
      <span className={`h-9 w-9 animate-spin rounded-full border-[3px] ${ring}`} aria-hidden />
      <span className={`text-caption ${text}`}>{label}</span>
    </div>
  );
}

const SPIN_SIZE = { 14: "h-3.5 w-3.5 border-2", 16: "h-4 w-4 border-2", 20: "h-5 w-5 border-2", 28: "h-7 w-7 border-[3px]" } as const;

/** 작은 돌아가는 고리. 글자와 함께 써서 무엇을 불러오는지 알린다. */
export function SpinRing({ size = 20, tone = "light" }: { size?: keyof typeof SPIN_SIZE; tone?: "light" | "deep" }) {
  const ring = tone === "deep" ? "border-on-deep/25 border-t-on-deep" : "border-line border-t-sea";
  return <span className={`inline-block shrink-0 animate-spin rounded-full ${SPIN_SIZE[size]} ${ring}`} aria-hidden />;
}

/** 카드 자리를 차지하는 로딩 칸: 돌아가는 고리 + "~ 불러오는 중…" */
export function LoadingBlock({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div role="status" className={`flex items-center justify-center gap-2 rounded-r12 bg-bg-sunken px-4 ${className}`}>
      <SpinRing size={20} />
      <span className="text-caption text-ink-secondary">{label}</span>
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-r12 ${className}`} aria-hidden />;
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <Inbox size={28} strokeWidth={1.75} className="text-ink-tertiary" aria-hidden />
      <p className="text-body font-medium text-ink-primary">{title}</p>
      {body && <p className="text-caption text-ink-secondary">{body}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ title, body, onRetry }: { title: string; body?: ReactNode; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <AlertCircle size={28} strokeWidth={1.75} className="text-risk" aria-hidden />
      <p className="text-body font-medium text-ink-primary">{title}</p>
      {body && <p className="text-caption text-ink-secondary">{body}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-bg-raised px-4 text-body font-medium text-sea">
          <RotateCw size={16} strokeWidth={1.75} aria-hidden /> 다시 시도
        </button>
      )}
    </div>
  );
}

export function Notice({ tone = "warn", children }: { tone?: "warn" | "risk" | "sea" | "citrus"; children: ReactNode }) {
  const t = { warn: "bg-warn-soft text-warn", risk: "bg-risk-soft text-risk", sea: "bg-sea-soft text-sea", citrus: "bg-citrus-soft text-citrus-ink" }[tone];
  return (
    <p role="status" className={`rounded-r12 px-3 py-2 text-caption ${t}`}>
      {children}
    </p>
  );
}

export function RowLink({ href, children, selected, label }: { href: string; children: ReactNode; selected?: boolean; label?: string }) {
  return (
    <Link href={href} aria-label={label} className={`flex min-h-11 items-center gap-3 rounded-r16 px-3 py-3 transition-colors hover:bg-bg-base ${selected ? "bg-sea-soft" : ""}`}>
      {children}
      <ChevronRight size={20} strokeWidth={1.75} className="ml-auto shrink-0 text-ink-tertiary" aria-hidden />
    </Link>
  );
}
