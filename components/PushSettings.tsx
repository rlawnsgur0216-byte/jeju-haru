"use client";
// 휴대폰 알림(웹 푸시) 켜기/끄기와 관심 목록 동기화.
// 켜면: 알림 허락 → 브라우저 구독 → 관심 행사·오일장의 "하루 전·당일" 알림 목록을 서버(/api/push)에 맡긴다.
// 관심 목록이 바뀌거나 하루가 지나면 PushSync가 목록을 다시 맡긴다. 끄면 서버에서 지운다.
import { useCallback, useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { kst } from "@/lib/date";
import { remindersFor } from "@/lib/push/reminders";
import type { Interest } from "@/lib/interests";
import { Card } from "./ui";
import { useInterests } from "./Interests";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const SYNC_KEY = "jh.pushSync";

type PushState = "loading" | "unsupported" | "ios-install" | "not-ready" | "denied" | "off" | "on";

function b64uToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const isIos = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await registration();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** 서버에 구독과 알림 목록을 맡긴다. 같은 날 같은 목록이면 다시 보내지 않는다(force 제외). */
async function upload(sub: PushSubscription, interests: Interest[], force = false, test = false): Promise<boolean> {
  const today = kst().ymd;
  const reminders = remindersFor(interests, today);
  const json = sub.toJSON();
  const sig = `${today}|${json.endpoint}|${reminders.map((r) => r.id).join(",")}`;
  if (!force && localStorage.getItem(SYNC_KEY) === sig) return true;
  const res = await fetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: { endpoint: json.endpoint, keys: json.keys }, reminders, ...(test ? { test: true } : {}) }),
  });
  if (res.ok) localStorage.setItem(SYNC_KEY, sig);
  return res.ok;
}

function usePush() {
  const [state, setState] = useState<PushState>("loading");
  const refresh = useCallback(async () => {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
      return;
    }
    if (!VAPID) return setState("not-ready");
    if (Notification.permission === "denied") return setState("denied");
    const sub = await currentSubscription().catch(() => null);
    setState(sub ? "on" : (await registration()) ? "off" : "not-ready");
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { state, refresh };
}

/** 앱 전체에 한 번: 알림을 켠 기기면 관심 목록이 바뀔 때·날이 바뀔 때 서버 목록을 맞춘다 */
export function PushSync() {
  const { list } = useInterests();
  useEffect(() => {
    if (!VAPID || typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    const t = setTimeout(() => {
      currentSubscription()
        .then((sub) => (sub ? upload(sub, list) : undefined))
        .catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [list]);
  return null;
}

const STATE_TEXT: Record<Exclude<PushState, "loading" | "on" | "off">, string> = {
  unsupported: "이 브라우저는 휴대폰 알림을 지원하지 않아요.",
  "ios-install": "아이폰은 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요. 공유 버튼 → “홈 화면에 추가” 뒤 그 아이콘으로 열어 주세요.",
  "not-ready": "휴대폰 알림은 배포된 앱(설치하거나 사이트로 연 앱)에서 켤 수 있어요.",
  denied: "알림이 차단돼 있어요. 휴대폰 설정 → 앱(또는 브라우저) → 알림에서 제주하루 알림을 허용해 주세요.",
};

export function PushSettings({ compact = false }: { compact?: boolean }) {
  const { state, refresh } = usePush();
  const { list } = useInterests();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const turnOn = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setMsg(perm === "denied" ? STATE_TEXT.denied : "알림을 허락해야 켤 수 있어요.");
        return;
      }
      const reg = await registration();
      if (!reg) return setMsg(STATE_TEXT["not-ready"]);
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(VAPID) }));
      if (!(await upload(sub, list, true, true))) {
        await sub.unsubscribe().catch(() => {});
        setMsg("알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.");
        return;
      }
      setMsg("휴대폰 알림을 켰어요. 확인 알림을 하나 보냈어요(안 오면 휴대폰 알림 설정을 확인해 주세요).");
    } catch {
      setMsg("알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const turnOff = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const sub = await currentSubscription();
      if (sub) {
        await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
        await sub.unsubscribe();
      }
      localStorage.removeItem(SYNC_KEY);
      setMsg("휴대폰 알림을 껐어요.");
    } catch {
      setMsg("알림을 끄지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const sendTest = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const sub = await currentSubscription();
      setMsg(sub && (await upload(sub, list, true, true)) ? "시험 알림을 보냈어요. 몇 초 안에 휴대폰에 떠야 해요." : "시험 알림을 보내지 못했어요. 잠시 후 다시 시도해 주세요.");
    } catch {
      setMsg("시험 알림을 보내지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const on = state === "on";
  const canToggle = state === "on" || state === "off";
  return (
    <Card className={compact ? "px-4 py-3" : "mt-3 px-5 py-4"} aria-labelledby="push-title">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="push-title" className={`flex items-center gap-2 ${compact ? "text-body font-semibold" : "text-heading"}`}>
            <BellRing size={compact ? 18 : 20} strokeWidth={1.75} className="text-citrus" aria-hidden /> 휴대폰 알림
          </h2>
          <p className="mt-0.5 break-keep text-caption text-ink-secondary">관심 등록한 행사·오일장 하루 전과 당일 오전 9시쯤</p>
        </div>
        {canToggle && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby="push-title"
            disabled={busy}
            onClick={on ? turnOff : turnOn}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center disabled:opacity-60"
          >
            <span className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors ${on ? "bg-sea" : "bg-ink-tertiary"}`} aria-hidden>
              <span className={`size-6 rounded-full bg-bg-raised shadow-card transition-transform ${on ? "translate-x-5" : ""}`} />
            </span>
          </button>
        )}
      </div>
      {state !== "loading" && !canToggle && <p className="mt-2 break-keep text-caption text-warn">{STATE_TEXT[state]}</p>}
      {msg && (
        <p role="status" className="mt-2 break-keep text-caption text-ink-secondary">
          {msg}
        </p>
      )}
      {on && (
        <button type="button" onClick={sendTest} disabled={busy} className="mt-1 inline-flex min-h-11 items-center text-caption font-medium text-sea disabled:opacity-60">
          시험 알림 보내기
        </button>
      )}
      {!compact && on && list.length === 0 && <p className="mt-2 text-caption text-ink-secondary">아직 관심 등록한 행사·오일장이 없어요. 하트를 누르면 알림 목록에 들어가요.</p>}
      {!compact && <p className="mt-2 text-label text-ink-tertiary">켜면 알림 주소와 관심 일정(제목·날짜)만 서버에 맡겨요 · 끄면 바로 지워요</p>}
    </Card>
  );
}
