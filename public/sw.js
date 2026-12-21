// 제주 하루 서비스 워커 (최소 구성)
// - 앱 셸(화면 HTML, 정적 파일)을 저장해 오프라인에서도 열리게 한다.
// - /api/weather 응답은 마지막 성공본을 저장해 오프라인 때 돌려준다.
// - 다른 사이트(카카오 지도 등)의 응답은 저장하지 않는다(같은 출처만 처리).
// - /api/agent(대화)는 저장하지 않는다.
// - 휴대폰 알림(웹 푸시): 서버가 보낸 관심 일정 "하루 전·당일" 알림을 띄우고, 누르면 해당 화면을 연다.
const VERSION = "jh-v3";
const SHELL = ["/", "/week", "/market", "/events", "/map", "/search", "/ask", "/community", "/me", "/alerts", "/offline"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(req, fallbackUrl) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreSearch: false });
    if (hit) return hit;
    if (fallbackUrl) {
      const fb = await cache.match(fallbackUrl);
      if (fb) return fb;
    }
    throw new Error("offline");
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 외부(카카오 등) 응답은 건드리지 않음
  if (url.pathname.startsWith("/api/agent")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
    return;
  }
  if (url.pathname.startsWith("/api/weather")) {
    e.respondWith(networkFirst(req));
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(networkFirst(req, "/offline"));
  }
});

self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { title: "제주 하루", body: e.data ? e.data.text() : "" };
  }
  const title = typeof data.title === "string" && data.title ? data.title : "제주 하루";
  e.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      tag: typeof data.tag === "string" ? data.tag : undefined,
      icon: "/icons/192",
      lang: "ko",
      data: { url: typeof data.url === "string" ? data.url : "/alerts" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const raw = (e.notification.data && e.notification.data.url) || "/alerts";
  // 앱 안 주소는 열린 창이 있으면 그 창에서, 바깥 주소(행사 공식 안내)는 새 창으로
  const url = new URL(raw, self.location.origin);
  e.waitUntil(
    (async () => {
      if (url.origin === self.location.origin) {
        const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        for (const w of wins) {
          if ("focus" in w) {
            await w.focus();
            if ("navigate" in w) return w.navigate(url.href);
            return;
          }
        }
      }
      return self.clients.openWindow(url.href);
    })(),
  );
});
