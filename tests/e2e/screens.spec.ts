import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const SHOTS = "tests/screenshots/latest";
mkdirSync(SHOTS, { recursive: true });

const ROUTES = [
  ["today", "/"],
  ["today-warn", "/?simulate=warn"],
  ["week", "/week"],
  ["market", "/market"],
  ["market-detail", "/market/jeju-minsok"],
  ["events", "/events"],
  ["community", "/community"],
  ["search", "/search"],
  ["me", "/me"],
  ["privacy", "/privacy"],
  ["map", "/map"],
  ["ask", "/ask"],
  ["offline", "/offline"],
] as const;

const VIEWPORTS = [
  ["375", { width: 375, height: 812 }],
  ["390", { width: 390, height: 844 }],
  ["1440", { width: 1440, height: 900 }],
] as const;

// 2026-12-16(수) 오전 10:24 KST로 고정: 배출·장터가 늘 같은 결과가 되도록.
// 바다·하늘 자료(/api/sea)는 실제 특보 유무에 따라 화면이 바뀌므로 늘 데모로 고정한다(?simulate=warn이면 그대로).
async function fixClock(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-16T10:24:00+09:00"));
  await page.route(/\/api\/(sea|events)\?/, (route) => {
    const u = new URL(route.request().url());
    if (!u.searchParams.has("simulate")) u.searchParams.set("simulate", "demo");
    if (u.pathname.endsWith("/events")) u.searchParams.set("today", "2026-12-16");
    return route.continue({ url: u.toString() });
  });
  // 후기(Supabase)는 실제 서버 대신 빈 목록으로: 화면이 늘 같게
  await page.route(/supabase\.co\/rest\/v1\//, (route) => route.fulfill({ json: [] }));
}

const SAMPLE_POST = {
  id: "11111111-1111-1111-1111-111111111111",
  user_id: "22222222-2222-2222-2222-222222222222",
  body: "아침 일찍 가니 붐비지 않았어요.\n귤이 싸요.",
  tag_type: "market",
  tag_ref: "jeju-minsok",
  tag_name: "제주민속오일시장",
  visited_on: "2026-12-12",
  hidden: false,
  visibility: "public",
  photos: [],
  created_at: "2026-12-16T00:00:00Z",
  updated_at: "2026-12-16T00:00:00Z",
  author: { nickname: "귤밭산책" },
};

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);
}

/** 화면에 보이는 버튼·링크·입력이 이름을 갖고 44px 이상인지 */
async function auditTargets(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const els = document.querySelectorAll<HTMLElement>("main a[href], main button, main input, nav a[href], nav button, [role=dialog] button");
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || st.visibility === "hidden" || el.closest("[aria-hidden=true]") || el.classList.contains("sr-only")) continue;
      // 카카오 지도 SDK가 그리는 로고·저작권 링크는 이용조건상 그대로 둬야 해서 제외(우리가 만든 핀 버튼은 검사)
      if (el.closest("[data-kakao-map]") && !el.hasAttribute("data-pin")) continue;
      const name = (el.getAttribute("aria-label") || el.textContent || (el as HTMLInputElement).labels?.[0]?.textContent || el.getAttribute("placeholder") || "").trim();
      const tag = `${el.tagName.toLowerCase()}「${name.slice(0, 20)}」`;
      if (!name) out.push(`이름 없음: ${el.outerHTML.slice(0, 80)}`);
      if (el.tagName !== "INPUT" && (r.height < 44 || r.width < 44)) {
        // 문장 속 링크는 예외(WCAG 2.5.8 inline 예외)
        if (!(el.tagName === "A" && st.display === "inline")) out.push(`44px 미만 ${Math.round(r.width)}x${Math.round(r.height)}: ${tag}`);
      }
    }
    return out;
  });
}

for (const [vpName, vp] of VIEWPORTS) {
  test.describe(`${vpName}px`, () => {
    test.use({ viewport: vp });
    for (const [name, path] of ROUTES) {
      test(`${name}: 가로 넘침·콘솔 오류·터치 영역·스크린샷`, async ({ page }) => {
        const errors: string[] = [];
        page.on("console", (m) => m.type() === "error" && !/Download the React DevTools|favicon/.test(m.text()) && errors.push(m.text()));
        page.on("pageerror", (e) => errors.push(e.message));
        await fixClock(page);
        await page.goto(path);
        await settle(page);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, "가로 스크롤이 생기면 안 됨").toBeLessThanOrEqual(0);

        const problems = await auditTargets(page);
        expect(problems, problems.join("\n")).toEqual([]);

        await page.screenshot({ path: `${SHOTS}/${vpName}-${name}.png`, fullPage: true });
        expect(errors, errors.join("\n")).toEqual([]);
      });
    }
  });
}

test.describe("390px 첫 화면", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("오늘: 스크롤 없이 날씨·배출·장이 보이고 탭바와 겹치지 않음(질문창은 물어보기 탭으로만)", async ({ page }) => {
    await fixClock(page);
    await page.goto("/");
    await settle(page);
    const tabTop = await page.locator("nav").last().evaluate((n) => n.getBoundingClientRect().top);
    for (const text of ["오늘 배출", "오늘 열리는 장"]) {
      const box = await page.getByText(text, { exact: true }).first().boundingBox();
      expect(box, text).not.toBeNull();
      expect(box!.y + box!.height).toBeLessThanOrEqual(tabTop);
    }
    await expect(page.getByRole("search")).toHaveCount(0);
  });

  test("오늘: 로고·한 줄 소개, 벨 → 알림 화면(새 알림·공지사항·이번 주 행사)", async ({ page }) => {
    await fixClock(page);
    await page.goto("/?simulate=warn");
    await settle(page);
    await expect(page.getByRole("heading", { level: 1, name: /제주 ᄒᆞ루/ })).toBeVisible();
    await expect(page.getByText("제주에 머무는 하루, 필요한 정보를 한눈에")).toBeVisible();
    await page.getByRole("link", { name: /^알림/ }).click();
    await expect(page.getByRole("heading", { name: "알림", exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/alerts/);
    // 벨 링크는 시험용 ?simulate를 넘기지 않아 알림 화면을 시험용 특보로 다시 연다
    await page.goto("/alerts?simulate=warn");
    await settle(page);
    await expect(page.getByText(/발효 중/).first()).toBeVisible(); // 시험용 특보가 새 알림 맨 위
    await page.getByRole("tab", { name: "공지사항" }).click();
    await expect(page.getByText("공연·전시 정보가 추가됐어요")).toBeVisible();
    await page.getByRole("tab", { name: "이번 주 행사" }).click();
    await expect(page.getByRole("link", { name: "행사 탭에서 전체 보기" })).toBeVisible();
  });

  // 특보가 2개 이상이고 한라산 안내까지 붙는 가장 긴 띠에서는 장터 카드가 첫 화면 아래로 갈 수 있음(DECISIONS 2026-12-16). 배출 카드까지는 보여야 함.
  test("오늘: 가장 긴 특보 띠가 있어도 배출 카드는 첫 화면에 보임", async ({ page }) => {
    await fixClock(page);
    await page.goto("/?simulate=warn");
    await settle(page);
    const tabTop = await page.locator("nav").last().evaluate((n) => n.getBoundingClientRect().top);
    const box = await page.getByText("오늘 배출", { exact: true }).first().boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(tabTop);
  });

  test("모든 화면: 맨 아래 내용이 탭바에 가리지 않음", async ({ page }) => {
    await fixClock(page);
    for (const path of ["/", "/week", "/events", "/market", "/market/jeju-minsok"]) {
      await page.goto(path);
      await settle(page);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(200);
      const { last, tabTop } = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        let bottom = 0;
        for (const el of main.querySelectorAll("*")) {
          const r = el.getBoundingClientRect();
          if (r.height > 0 && getComputedStyle(el).position !== "fixed" && !el.closest("[style*='fixed'], .fixed")) bottom = Math.max(bottom, r.bottom);
        }
        const navs = document.querySelectorAll("nav");
        return { last: bottom, tabTop: navs[navs.length - 1].getBoundingClientRect().top };
      });
      expect(last, path).toBeLessThanOrEqual(tabTop + 1);
    }
  });

  test("오프라인이면 알림 띠가 보임", async ({ page, context }) => {
    await fixClock(page);
    await page.goto("/week");
    await settle(page);
    await context.setOffline(true);
    await expect(page.getByText(/오프라인/).first()).toBeVisible();
    await context.setOffline(false);
  });

  test("키보드만으로 탭바 이동", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    // 홈 카드 수(특보·행사·장소)에 따라 누를 것의 수가 달라져 넉넉히 센다.
    let label: string | undefined;
    for (let i = 0; i < 100 && label !== "장·행사"; i++) {
      await page.keyboard.press("Tab");
      label = await page.evaluate(() => document.activeElement?.textContent?.trim());
    }
    expect(label).toBe("장·행사");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/market$/);
  });

  test("물어보기: 데모 표시와 답변·확인한 정보·출처 칩", async ({ page }) => {
    await fixClock(page);
    await page.goto("/ask");
    await settle(page);
    await expect(page.getByText("데모", { exact: true }).first()).toBeVisible();
    await page.getByRole("textbox").fill("오늘 플라스틱 버려도 돼?");
    await page.keyboard.press("Enter");
    await expect(page.getByText("확인한 정보")).toBeVisible();
    await expect(page.getByText(/낼 수 (있는|없는) (날|시간)/)).toBeVisible(); // 서버는 실제 시각 기준
    await expect(page.getByText(/제주 배출 규칙/).first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/390-ask-answer.png`, fullPage: true });
  });
});

test.describe("바다·하늘 정보", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("특보가 있을 때만 오늘 화면 맨 위에 띠가 보이고, 한 줄에도 반영", async ({ page }) => {
    await fixClock(page);
    await page.goto("/");
    await settle(page);
    await expect(page.getByText(/발효 중$/)).toHaveCount(0);

    await page.goto("/?simulate=warn");
    await settle(page);
    const banner = page.getByRole("status").filter({ hasText: "발효 중" });
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("데모 특보");
    await expect(banner.getByRole("link", { name: /한라산/ })).toHaveAttribute("href", /jeju\.go\.kr\/hallasan/);
    const bannerBox = await banner.boundingBox();
    const heroBox = await page.locator("#hero-title").locator("..").boundingBox();
    expect(bannerBox!.y, "특보 띠가 날씨 카드 위").toBeLessThan(heroBox!.y);
    await expect(page.getByText(/주의보가 발효 중이에요/)).toBeVisible();
  });

  test("날씨 카드에 바람 체감·미세먼지·일출·일몰, 오늘 바다 카드에 물때(섬 배편은 없음)", async ({ page }) => {
    await fixClock(page);
    await page.goto("/?simulate=warn");
    await settle(page);
    await expect(page.getByText(/^바람 지금 [\d.]+m\/s/)).toBeVisible();
    await expect(page.getByText(/미세먼지 (좋음|보통|나쁨|매우나쁨)/)).toBeVisible();
    await expect(page.locator("li", { hasText: /^일출\s*\d\d:\d\d/ })).toBeVisible();
    await expect(page.locator("li", { hasText: /^일몰\s*\d\d:\d\d$/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "오늘 바다" }).getByText("섬 배편")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "오늘 바다" })).toBeVisible();
    await expect(page.getByText(/^만조 /)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/390-today-sea.png`, fullPage: true });
  });

  test("주간: 이번 주 정보만(날짜 상세 없음), 배출 요일표·오일장, 바람 단위(m/s) 안내", async ({ page }) => {
    await fixClock(page);
    await page.goto("/week");
    await settle(page);
    await expect(page.getByRole("button", { name: /12월 18일 금요일/ })).toHaveCount(0);
    await expect(page.getByText(/12월 18일 금요일/)).toBeAttached(); // 날씨 칸은 읽기 전용
    const waste = page.getByRole("region", { name: "이번 주 배출" });
    await expect(waste.getByRole("table")).toBeVisible();
    await expect(waste.getByRole("rowheader", { name: "종이" })).toBeVisible();
    await expect(waste.getByText(/매일 배출 가능: .*일반·음식물/)).toBeVisible();
    // 12/16(수)는 플라스틱 되는 날, 12/17(목)은 종이 되는 날
    const plastic = waste.getByRole("row", { name: /플라스틱/ });
    await expect(plastic.getByRole("cell").nth(0).getByLabel("낼 수 있어요")).toBeVisible();
    const market = page.getByRole("region", { name: "이번 주 오일장" });
    // 기본은 날마다 한 줄 요약(간략히), 펼치면 시장 링크
    await expect(market.getByRole("listitem")).toHaveCount(7);
    await expect(market.getByText(/제주/).first()).toBeVisible();
    await market.getByRole("button", { name: "거리·상세 보기" }).click();
    await expect(market.getByRole("link", { name: /제주민속오일시장/ }).first()).toBeVisible();
    await expect(page.getByText("단위 (m/s)")).toBeVisible();
    await expect(page.getByText(/^일출 /)).toHaveCount(0);
  });

  test("주간: 아래에 나들이·물때 카드, 예비특보는 있을 때만", async ({ page }) => {
    await fixClock(page);
    await page.goto("/week");
    await settle(page);
    await expect(page.getByRole("heading", { name: "이번 주 나들이" })).toBeVisible();
    await expect(page.getByText("가장 좋은 날")).toBeVisible();
    await expect(page.getByRole("heading", { name: "이번 주 물때" })).toBeVisible();
    await expect(page.getByText(/물높이 차 \d+cm/).first()).toBeVisible();
    // 제주 행사(키가 없는 시험 환경은 데모): 주간은 이번 주에 열려 있는 행사(행사 탭과 같은 기준)
    await expect(page.getByRole("heading", { name: "이번 주 제주 행사" })).toBeVisible();
    const ev = page.getByRole("region", { name: "이번 주 제주 행사" });
    await expect(ev.getByText(/데모 행사 1 /)).toBeVisible(); // 진행 중도 포함
    await expect(ev.getByText(/데모 행사 2/)).toBeVisible();
    await expect(ev.getByText(/데모 행사 3/)).toHaveCount(0); // 처음엔 2개만(간략히)
    await ev.getByRole("button", { name: /더 보기/ }).click();
    await expect(ev.getByText(/데모 행사 3/)).toBeVisible();
    await expect(ev.getByText(/데모 행사 4/)).toHaveCount(0); // 다음 주 이후는 행사 탭에
    await expect(ev.getByRole("link", { name: /행사 탭에서 전체 보기/ })).toHaveAttribute("href", "/events");
    // 순서(2026-12-18 사용자 결정): 날씨 → 배출 → 행사 → 오일장 → 나들이 → 물때
    const ys = await Promise.all(["이번 주 배출", "이번 주 제주 행사", "이번 주 오일장", "이번 주 나들이", "이번 주 물때"].map(async (n) => (await page.getByRole("heading", { name: n }).boundingBox())!.y));
    expect([...ys].sort((x, y) => x - y)).toEqual(ys);
    await expect(page.getByRole("heading", { name: "다가오는 특보" })).toHaveCount(0);
    await page.goto("/week?simulate=warn");
    await settle(page);
    await expect(page.getByRole("heading", { name: "다가오는 특보" })).toBeVisible();
    await expect(page.getByText("풍랑 예비특보")).toBeVisible();
  });

  test("오늘: 지금 열리는 제주 행사 카드(진행 중 배지, 다가오는 행사는 행사 탭으로)", async ({ page }) => {
    await fixClock(page);
    await page.goto("/");
    await settle(page);
    const card = page.getByRole("region", { name: "지금 열리는 제주 행사" });
    await expect(card).toBeVisible();
    await expect(card.getByText(/데모 행사 1/)).toBeVisible();
    await expect(card.getByText("진행 중")).toBeVisible();
    await expect(card.getByText(/데모 행사 2/)).toHaveCount(0);
    await expect(card.getByRole("link", { name: /다가오는 행사 4개/ })).toHaveAttribute("href", "/events");
  });

  test("오늘: 카드 순서(날씨→배출→장→행사→가기 좋은 곳→바다), 배출은 낼 수 있는 것만 + 클린하우스 위치", async ({ page }) => {
    await fixClock(page);
    await page.goto("/");
    await settle(page);
    const ys = await Promise.all(["오늘 배출", "오늘 열리는 장", "지금 열리는 제주 행사", "오늘 가기 좋은 곳", "오늘 바다"].map(async (n) => (await page.getByRole("heading", { name: n }).boundingBox())!.y));
    expect([...ys].sort((x, y) => x - y)).toEqual(ys);
    const waste = page.getByRole("region", { name: "오늘 배출" });
    await expect(waste.getByText("플라스틱", { exact: true })).toBeVisible(); // 12/16(수) 되는 날
    await expect(waste.getByText("종이")).toHaveCount(0); // 안 되는 품목은 아예 안 보임
    await expect(waste.getByLabel("오늘은 안 돼요")).toHaveCount(0);
    await waste.getByRole("link", { name: /클린하우스 위치/ }).click();
    await expect(page).toHaveURL(/\/map$/);
    await expect(page.getByRole("heading", { name: "가까운 클린하우스" })).toBeVisible();
    // 개발 모드 표시(N 동그라미)가 왼쪽 위를 덮어 키보드로 누른다(배포 화면엔 없음)
    await page.getByRole("link", { name: "오늘 화면으로 돌아가기" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/$/);
  });

  test("탭바: 오늘·주간·장·행사·커뮤니티·내 정보, 장·행사 안에서 오일장↔행사 전환", async ({ page }) => {
    await fixClock(page);
    await page.goto("/");
    await settle(page);
    const nav = page.getByRole("navigation", { name: "주요 화면" });
    await expect(nav.getByRole("link")).toHaveText(["오늘", "주간", "장·행사", "커뮤니티", "내 정보"]);
    await nav.getByRole("link", { name: "장·행사" }).click();
    await expect(page).toHaveURL(/\/market$/);
    await page.getByRole("link", { name: "행사·공연·전시" }).click();
    await expect(page).toHaveURL(/\/events$/);
    await expect(nav.getByRole("link", { name: "장·행사" })).toHaveAttribute("aria-current", "page");
    await settle(page);
    await expect(page.getByRole("heading", { name: "제주 행사", level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: /지금 열리는 행사/ }).getByText(/데모 행사 1/)).toBeVisible();
    await expect(page.getByRole("region", { name: /이번 주에 시작/ }).getByText(/데모 행사 2/)).toBeVisible();
    await expect(page.getByRole("region", { name: /그 뒤에 시작/ }).getByText(/데모 행사 4/)).toBeVisible();
    await expect(page.getByText("데모", { exact: true }).first()).toBeVisible();
  });

  test("커뮤니티: 공유 글·예시 글, 종류 칩 없음, 옛 후기 주소는 커뮤니티로", async ({ page }) => {
    await fixClock(page);
    const asked: string[] = [];
    await page.route(/supabase\.co\/rest\/v1\/posts/, (route) => {
      asked.push(route.request().url());
      const url = route.request().url();
      return route.fulfill({ json: url.includes("tag_type=eq.place") ? [] : [SAMPLE_POST] });
    });
    await page.goto("/events?tab=reviews");
    await expect(page).toHaveURL(/\/community$/);
    await settle(page);
    await expect(page.getByRole("heading", { name: "커뮤니티", level: 1 })).toBeVisible();
    expect(asked.some((u) => u.includes("visibility=eq.public"))).toBe(true); // 공개 글만 요청
    await expect(page.getByRole("button", { name: /신고/ })).toHaveCount(0); // 로그인 전에는 신고 없음
    const post = page.getByRole("article").first();
    await expect(post.getByText("귤이 싸요.")).toBeVisible();
    await expect(post.getByText(/귤밭산책/)).toBeVisible();
    await expect(post.getByRole("link", { name: /제주민속오일시장/ })).toHaveAttribute("href", "/market/jeju-minsok");
    await expect(page.getByText(/예시 글 · 실제 사용자 글이 아니에요/)).toBeVisible();
    // 글 종류 칩(전체·행사·오일장·장소·일상)은 뺐다(2026-12-19)
    await expect(page.getByRole("group", { name: "글 종류" })).toHaveCount(0);
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "개인정보 처리방침", level: 1 })).toBeVisible();
    await expect(page.getByText(/위치정보\(GPS\)/)).toBeVisible();
  });

  test("커뮤니티 서버가 안 되면 오류와 다시 시도", async ({ page }) => {
    await fixClock(page);
    await page.route(/supabase\.co\/rest\/v1\/posts/, (route) => route.abort());
    await page.goto("/community");
    await settle(page);
    await expect(page.getByText("공유된 글을 불러오지 못했어요")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
  });

  test("돋보기 버튼: 검색 화면이 열리고 질문을 AI에게 넘길 수 있음", async ({ page }) => {
    await fixClock(page);
    await page.goto("/");
    await settle(page);
    await page.getByRole("button", { name: "검색하거나 AI에게 물어보기" }).click();
    await expect(page).toHaveURL(/\/search$/);
    await page.locator("input").first().fill("동문시장");
    await expect(page.getByText(/동문시장.*물어보기/).first()).toBeVisible();
  });

  test("API가 느리면 돌아가는 아이콘과 '불러오는 중' 글자", async ({ page }) => {
    await fixClock(page);
    await page.route("**/api/**", async (r) => {
      await new Promise((x) => setTimeout(x, 3000));
      await r.continue();
    });
    await page.goto("/");
    await expect(page.getByRole("status").filter({ hasText: "날씨 불러오는 중" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "오늘 바다 정보 불러오는 중" })).toBeVisible();
    await expect(page.locator(".animate-spin").first()).toBeVisible();
    await page.goto("/week");
    await expect(page.getByRole("status").filter({ hasText: "이번 주 물때 불러오는 중" })).toBeVisible();
  });

  test("장터 상세: 시장 위치 카드(지도 또는 확인 필요)", async ({ page }) => {
    await fixClock(page);
    await page.goto("/market/jeju-minsok");
    await settle(page);
    await expect(page.getByRole("heading", { name: "시장 위치" })).toBeVisible();
    await expect(page.getByRole("link", { name: /카카오맵/ })).toBeVisible();
  });
});

test("커뮤니티: 태그 검색과 관련 검색어", async ({ page }) => {
  await page.goto("/community");
  const box = page.getByRole("searchbox", { name: /글 검색/ });
  await expect(box).toBeVisible();
  await page.getByRole("button", { name: "#바다 태그로 검색" }).first().click();
  await expect(box).toHaveValue("#바다");
  await expect(page.getByText(/검색 결과 \d+개/)).toBeVisible();
  // 공유된 실제 글이 없으면 예시 글 태그로 '많이 쓰인 태그'를 만들지 않는다
  await box.fill("");
  await expect(page.getByText("많이 쓰인 태그")).toHaveCount(0);
});

test("없는 주소는 한국어 안내와 홈으로 돌아가기", async ({ page }) => {
  for (const path of ["/없는화면", "/market/잘못된주소"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "페이지를 찾을 수 없어요" })).toBeVisible();
    await expect(page.getByRole("link", { name: "홈으로 돌아가기" })).toBeVisible();
  }
});

test("물어보기 입력창: 300자 제한과 글자 수", async ({ page }) => {
  await page.goto("/ask");
  const input = page.getByLabel(/Agent에게 물어보기/);
  await input.fill("가".repeat(320));
  await expect(input).toHaveValue("가".repeat(300));
  await expect(page.getByText("300/300")).toBeVisible();
});

test("오일장 하트 → 내 정보 관심 목록, 문의는 로그인 안내", async ({ page }) => {
  await page.goto("/market/jungmun");
  const heart = page.getByRole("button", { name: /중문오일시장 관심 등록/ });
  await heart.click();
  await expect(page.getByRole("button", { name: /중문오일시장 관심 해제/ })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/me");
  await expect(page.getByRole("heading", { name: "관심 목록" })).toBeVisible();
  await expect(page.getByText("중문오일시장").first()).toBeVisible();
  await page.goto("/inquiry");
  await expect(page.getByRole("heading", { name: "문의하기" })).toBeVisible();
});

test("오늘의 정보 ↔ 오늘 할 일: 자동 할 일 체크·숨기기, 내 할 일 적기·체크·지우기, 배출 문구는 날짜로", async ({ page }) => {
  await fixClock(page);
  await page.goto("/");
  await settle(page);
  await expect(page.getByText("16일 오후 3시부터 17일 오전 4시까지 배출 가능")).toBeVisible();
  await page.getByRole("tab", { name: "오늘의 일정" }).click();
  await expect(page.getByRole("heading", { name: "오늘의 일정" })).toBeVisible();
  // 자동으로 채운 할 일: 배출(그날 날짜·시간)이 있고, 숨기기·다시 보기
  await expect(page.getByText("16일 오후 3시 ~ 17일 오전 4시 · 클린하우스")).toBeVisible();
  const waste = page.getByRole("checkbox", { name: /내놓기$/ });
  await waste.click();
  await expect(waste).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: /내놓기 오늘은 숨기기$/ }).click();
  await expect(waste).toHaveCount(0);
  await page.getByRole("button", { name: /숨긴 1개 다시 보기/ }).click();
  await expect(waste).toHaveAttribute("aria-checked", "true");
  const input = page.getByLabel("오늘의 일정 적기");
  await input.fill("동문시장 들르기");
  await input.press("Enter");
  const item = page.getByRole("checkbox", { name: "동문시장 들르기" });
  await expect(item).toHaveAttribute("aria-checked", "false");
  await item.click();
  await expect(item).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText(/· 2\/\d+ 완료/)).toBeVisible();
  await page.getByRole("button", { name: "동문시장 들르기 지우기" }).click();
  await expect(page.getByRole("checkbox", { name: "동문시장 들르기" })).toHaveCount(0);
  await page.getByRole("tab", { name: "오늘의 정보" }).click();
  await expect(page.getByRole("heading", { name: "오늘 배출" })).toBeVisible();
});
