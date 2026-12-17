// 화면 점검: 390px·1440px에서 가로 넘침, 44px보다 작은 누르는 영역, 이름 없는 버튼·링크를 찾는다. 먼저 npm run dev를 켜고 실행.
const { chromium } = require("@playwright/test");
const BASE = process.env.BASE || "http://localhost:3000";
const routes = ["/", "/week", "/market", "/market/jeju-minsok", "/events", "/events?tab=reviews", "/ask", "/map", "/me", "/privacy"];
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    for (const r of routes) {
      await p.goto(BASE + r, { waitUntil: "networkidle" }).catch(() => {});
      await p.waitForTimeout(1500);
      const res = await p.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const over = document.documentElement.scrollWidth > vw + 1;
        const small = [];
        for (const el of document.querySelectorAll("a,button,input,select,textarea,[role=tab],[role=button]")) {
          const st = getComputedStyle(el);
          if (st.visibility === "hidden" || st.display === "none") continue;
          const rc = el.getBoundingClientRect();
          if (!rc.width || !rc.height) continue;
          // inline links inside running text are exempt
          if (el.tagName === "A" && st.display === "inline" && el.parentElement && /^(P|DD|LI|SPAN)$/.test(el.parentElement.tagName) && el.parentElement.textContent.length > el.textContent.length + 10) continue;
          if (el.closest("[data-kakao-map]")) continue;
          if (rc.height < 43.5 || rc.width < 43.5) small.push(`${el.tagName.toLowerCase()}"${(el.getAttribute("aria-label") || el.textContent || el.type || "").trim().slice(0, 18)}" ${Math.round(rc.width)}x${Math.round(rc.height)}`);
        }
        const noName = [...document.querySelectorAll("button,a")].filter((e) => !(e.getAttribute("aria-label") || e.textContent.trim() || e.getAttribute("title")) && e.getBoundingClientRect().width).length;
        return { over, small: [...new Set(small)].slice(0, 8), noName };
      });
      if (res.over || res.small.length || res.noName) console.log(w, r, JSON.stringify(res));
    }
    await p.close();
  }
  await b.close();
  console.log("done");
})();
