"use client";
// 검색 화면(떠 있는 돋보기 버튼으로 들어옴): 장소(카카오 지도 검색, 클린하우스 포함)·오일장·제주 행사를 찾고, 무엇이든 AI에게 물어볼 수 있다.
// 카카오 검색 결과(좌표·주소·장소 ID)는 이 화면의 메모리에만 두고 저장·캐시하지 않는다(CLAUDE.md 데이터 규칙).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { PlacePhoto, PhotoCredit } from "@/components/PlacePhoto";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarHeart, ExternalLink, MapPin, Phone, Search, Sparkles, Store, Trash2, X } from "lucide-react";
import { PENDING_QUESTION_KEY, MAX_QUESTION } from "@/components/AskBar";
import { usePlace } from "@/components/PlaceProvider";
import { useEvents, useNow, useOnline } from "@/components/hooks";
import { KAKAO_KEY, loadKakao } from "@/components/kakao/loadKakao";
import { Card, EmptyState, ErrorState, LoadingBlock, Notice } from "@/components/ui";
import { formatRange, kst } from "@/lib/date";

/** 마지막 글자에 받침이 있으면 true(조사 이/가 고르기). 한글이 아니면 받침 없음으로 본다 */
function endsWithFinal(word: string) {
  const c = word.trim().charCodeAt(word.trim().length - 1) - 0xac00;
  return c >= 0 && c <= 11171 && c % 28 !== 0;
}
import { daysLabel, marketData } from "@/lib/markets";

interface PlaceHit {
  id: string;
  name: string;
  category: string;
  address: string;
  phone: string;
  url: string;
  distance: number | null;
}

type PlaceState = { status: "idle" } | { status: "loading" } | { status: "error"; error: string } | { status: "ok"; hits: PlaceHit[] };

const QUICK = [
  { href: "/map", label: "가까운 클린하우스", icon: Trash2 },
  { href: "/market", label: "오일장 달력", icon: Store },
  { href: "/events", label: "제주 행사", icon: CalendarHeart },
] as const;

const SUGGEST = ["오늘 바람 괜찮아?", "이번 주 제주 행사 알려줘", "비 오는 날 아이랑 갈 만한 곳", "제주 한 달 살기 장보기 팁"];

/** 제주도 전체를 덮는 사각형(남서·북동). 섬 밖 결과를 빼려고 쓴다. */
const JEJU_SW = [33.1, 126.1] as const;
const JEJU_NE = [33.6, 127.0] as const;

function norm(s: string) {
  return s.replace(/\s/g, "").toLowerCase();
}

export function SearchScreen() {
  const router = useRouter();
  const online = useOnline();
  const now = useNow();
  const { place } = usePlace();
  const ev = useEvents(!!now);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<PlaceState>({ status: "idle" });
  const inputRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  useEffect(() => inputRef.current?.focus(), []);

  function ask(text: string) {
    const t = text.trim().slice(0, MAX_QUESTION);
    if (!t) return;
    sessionStorage.setItem(PENDING_QUESTION_KEY, t);
    router.push("/ask");
  }

  async function searchPlaces(text: string) {
    const my = ++seq.current;
    if (!KAKAO_KEY) return setPlaces({ status: "error", error: "지도 검색 키가 없어 장소를 찾을 수 없어요." });
    if (!navigator.onLine) return setPlaces({ status: "error", error: "오프라인이에요. 인터넷이 연결되면 다시 찾아 주세요." });
    setPlaces({ status: "loading" });
    try {
      const kakao = await loadKakao();
      const ps = new kakao.maps.services.Places();
      const bounds = new kakao.maps.LatLngBounds(new kakao.maps.LatLng(...JEJU_SW), new kakao.maps.LatLng(...JEJU_NE));
      const hits = await new Promise<PlaceHit[]>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error("timeout")), 8000);
        ps.keywordSearch(
          text,
          (data: any[], status: string) => {
            clearTimeout(t);
            if (status === kakao.maps.services.Status.ZERO_RESULT) return resolve([]);
            if (status !== kakao.maps.services.Status.OK) return reject(new Error(status));
            resolve(
              data.map((d) => ({
                id: String(d.id),
                name: d.place_name,
                category: String(d.category_name ?? "").split(" > ").slice(-1)[0] ?? "",
                address: d.road_address_name || d.address_name || "",
                phone: d.phone ?? "",
                url: d.place_url,
                distance: d.distance ? Number(d.distance) : null,
              })),
            );
          },
          { bounds, location: new kakao.maps.LatLng(place.lat, place.lng), size: 10 },
        );
      });
      // 카카오는 정확도순으로 주므로, 화면 안내대로 가까운 순으로 다시 정렬한다(거리 모르는 곳은 뒤로)
      hits.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
      if (my === seq.current) setPlaces({ status: "ok", hits });
    } catch {
      if (my === seq.current) setPlaces({ status: "error", error: "장소를 찾지 못했어요. 잠시 뒤 다시 시도해 주세요." });
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const t = q.trim();
    if (!t) return;
    setQuery(t);
    void searchPlaces(t);
  }

  const k = norm(query);
  const markets = k ? marketData.markets.filter((m) => norm(`${m.name}${m.area}${m.filter_label}`).includes(k) || (k.includes("오일장") && k.length <= 4)) : [];
  const events = k && ev.data ? ev.data.events.filter((e) => norm(`${e.title}${e.addr ?? ""}`).includes(k)) : [];
  const wantsCleanhouse = /클린하우스|재활용|분리수거|쓰레기/.test(query);
  const today = now ? kst(now).ymd : null;

  return (
    <main id="main" className="px-5 pt-[env(safe-area-inset-top)] pb-[calc(100px+env(safe-area-inset-bottom))]">
      <form onSubmit={submit} role="search" className="sticky top-0 z-20 -mx-5 flex items-center gap-2 bg-bg-base/95 px-3 pt-3 pb-3 backdrop-blur">
        <button type="button" onClick={() => router.back()} aria-label="뒤로" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-bg-sunken">
          <ArrowLeft size={22} strokeWidth={1.75} aria-hidden />
        </button>
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-bg-raised pr-1 pl-4 focus-within:border-sea focus-within:ring-2 focus-within:ring-sea">
          <Search size={18} strokeWidth={1.75} className="shrink-0 text-ink-tertiary" aria-hidden />
          <label htmlFor="search-input" className="sr-only">
            장소·클린하우스·오일장·행사 검색, 또는 질문
          </label>
          <input
            id="search-input"
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={MAX_QUESTION}
            enterKeyHint="search"
            placeholder="장소, 클린하우스, 행사, 무엇이든"
            className="h-full min-w-0 flex-1 self-stretch bg-transparent text-body text-ink-primary outline-none placeholder:text-ink-tertiary"
          />
          {q && (
            <button type="button" onClick={() => { setQ(""); setQuery(""); setPlaces({ status: "idle" }); inputRef.current?.focus(); }} aria-label="검색어 지우기" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-tertiary">
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          )}
        </div>
      </form>

      {!online && (
        <div className="mb-3">
          <Notice>오프라인이에요. 오일장은 찾을 수 있지만 장소 검색과 AI 질문은 인터넷이 필요해요.</Notice>
        </div>
      )}

      {/* AI에게 묻기: 검색어가 있으면 그 말로, 없으면 예시 질문 */}
      <Card className="px-4 py-3" aria-labelledby="ai-title">
        <h2 id="ai-title" className="flex items-center gap-2 text-label font-semibold text-ink-secondary">
          <Sparkles size={16} strokeWidth={1.75} className="text-sea" aria-hidden /> AI에게 물어보기
        </h2>
        {q.trim() ? (
          <button type="button" disabled={!online} onClick={() => ask(q)} className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-r12 text-left text-body text-ink-primary disabled:opacity-50">
            <span className="min-w-0 flex-1 truncate">&lsquo;{q.trim()}&rsquo; 물어보기</span>
            <span className="shrink-0 text-caption font-medium text-sea">질문하기</span>
          </button>
        ) : (
          <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
            {SUGGEST.map((s) => (
              <button key={s} type="button" disabled={!online} onClick={() => ask(s)} className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line bg-bg-base px-4 text-body whitespace-nowrap text-sea disabled:opacity-40">
                {s}
              </button>
            ))}
          </div>
        )}
      </Card>

      {!query && (
        <section aria-labelledby="quick-title" className="mt-4">
          <h2 id="quick-title" className="px-1 text-label font-semibold text-ink-secondary">바로 가기</h2>
          <ul className="mt-2 grid grid-cols-3 gap-2">
            {QUICK.map(({ href, label, icon: I }) => (
              <li key={href}>
                <Link href={href} className="flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-r16 border border-line bg-bg-raised px-2 text-center text-caption font-medium text-ink-primary">
                  <I size={22} strokeWidth={1.75} className="text-sea" aria-hidden />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 px-1 text-caption text-ink-secondary">
            장소 이름(예: 협재해수욕장, 동문시장), &lsquo;클린하우스&rsquo;, 행사 이름으로 찾거나, 궁금한 걸 그대로 적고 AI에게 물어보세요. 장소는 {place.name}에서 가까운 순서로 보여요.
          </p>
        </section>
      )}

      {query && (
        <div aria-live="polite">
          {wantsCleanhouse && (
            <Link href="/map" className="mt-3 flex min-h-11 items-center gap-3 rounded-r16 bg-sea-soft px-4 py-3 text-body font-medium text-sea">
              <Trash2 size={20} strokeWidth={1.75} aria-hidden /> 지도에서 가까운 클린하우스 보기
            </Link>
          )}

          {markets.length > 0 && (
            <Card className="mt-3 px-4 py-2" aria-labelledby="sr-markets">
              <h2 id="sr-markets" className="pt-2 text-label font-semibold text-ink-secondary">오일장 {markets.length}</h2>
              <ul className="divide-y divide-line">
                {markets.map((m) => (
                  <li key={m.id}>
                    <Link href={`/market/${m.id}`} className="flex min-h-14 items-center gap-3 py-2">
                      <Store size={20} strokeWidth={1.75} className="shrink-0 text-citrus-ink" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body font-medium text-ink-primary">{m.name}</span>
                        <span className="block text-caption text-ink-secondary">{daysLabel(m)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {events.length > 0 && today && (
            <Card className="mt-3 px-4 py-2" aria-labelledby="sr-events">
              <h2 id="sr-events" className="pt-2 text-label font-semibold text-ink-secondary">제주 행사 {events.length}</h2>
              <ul className="divide-y divide-line">
                {events.slice(0, 8).map((e) => (
                  <li key={e.id}>
                    <a href={e.link} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center gap-3 py-2">
                      <CalendarHeart size={20} strokeWidth={1.75} className="shrink-0 text-sea" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body font-medium text-ink-primary">{e.title}</span>
                        <span className="block text-caption text-ink-secondary">{formatRange(e.start, e.end)}</span>
                      </span>
                      <ExternalLink size={16} strokeWidth={1.75} className="shrink-0 text-ink-tertiary" aria-label="새 창" />
                    </a>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="mt-3 px-4 py-2" aria-labelledby="sr-places">
            <h2 id="sr-places" className="pt-2 text-label font-semibold text-ink-secondary">
              장소 {places.status === "ok" ? places.hits.length : ""}
            </h2>
            {places.status === "loading" && <LoadingBlock label="카카오 지도에서 찾는 중…" className="my-2 h-[120px] rounded-r16" />}
            {places.status === "error" && <ErrorState title="장소 검색을 못 했어요" body={places.error} onRetry={() => void searchPlaces(query)} />}
            {places.status === "ok" && places.hits.length === 0 && (
              <EmptyState title="제주에서 찾은 장소가 없어요" body="이름을 조금 다르게 적어 보거나, 위의 'AI에게 물어보기'를 눌러 보세요." />
            )}
            {places.status === "ok" && places.hits.length > 0 && (
              <ul className="divide-y divide-line">
                {places.hits.map((h) => (
                  <li key={h.id} className="flex items-center gap-1 py-1">
                    <a href={h.url} target="_blank" rel="noopener noreferrer" className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-1" aria-label={`${h.name} 카카오맵에서 보기(새 창)`}>
                      <PlacePhoto name={h.name} size={48} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body font-medium text-ink-primary">{h.name}</span>
                        <span className="block truncate text-caption text-ink-secondary">
                          {[h.category, h.distance != null ? (h.distance < 1000 ? `${h.distance}m` : `${(h.distance / 1000).toFixed(1)}km`) : null, h.address].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </a>
                    {h.phone && (
                      <a href={`tel:${h.phone}`} aria-label={`${h.name} 전화 걸기`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sea hover:bg-sea-soft">
                        <Phone size={18} strokeWidth={1.75} aria-hidden />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="pb-2 text-label text-ink-secondary">
              장소는 카카오 지도 검색 결과이며 저장하지 않아요 · 거리는 {place.name} 기준
              <PhotoCredit />
            </p>
          </Card>
          {ev.data && ev.data.events.length > 0 && events.length === 0 && (
            <p className="mt-2 px-1 text-caption text-ink-secondary">
              앞으로 60일 제주 행사({formatRange(ev.data.from, ev.data.to)}) 중에는 &lsquo;{query}&rsquo;{endsWithFinal(query) ? "이" : "가"} 들어간 행사가 없어요.
            </p>
          )}
        </div>
      )}
    </main>
  );
}
