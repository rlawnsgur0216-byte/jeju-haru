import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const SHOTS = "tests/screenshots/latest";
mkdirSync(SHOTS, { recursive: true });

const ROUTES = [
  ["today", "/"],
  ["week", "/week"],
  ["market", "/market"],
  ["market-detail", "/market/jeju-minsok"],
  ["map", "/map"],
  ["ask", "/ask"],
  ["offline", "/offline"],
] as const;

const VIEWPORTS = [
  ["375", { width: 375, height: 812 }],
  ["390", { width: 390, height: 844 }],
  ["1440", { width: 1440, height: 900 }],
] as const;

// 2026-12-16(수) 오전 10:24 KST로 고정: 배출·장터가 늘 같은 결과가 되도록
async function fixClock(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-16T10:24:00+09:00"));
}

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

  test("오늘: 스크롤 없이 날씨·배출·장·질문창이 보이고 탭바와 겹치지 않음", async ({ page }) => {
    await fixClock(page);
    await page.goto("/");
    await settle(page);
    const tabTop = await page.locator("nav").last().evaluate((n) => n.getBoundingClientRect().top);
    for (const text of ["오늘 배출", "오늘 열리는 장"]) {
      const box = await page.getByText(text, { exact: true }).first().boundingBox();
      expect(box, text).not.toBeNull();
      expect(box!.y + box!.height).toBeLessThanOrEqual(tabTop);
    }
    const ask = await page.getByRole("search").boundingBox();
    expect(ask!.y + ask!.height, "질문창이 탭바 위에 있어야 함").toBeLessThanOrEqual(tabTop);
  });

  test("모든 화면: 맨 아래 내용이 탭바에 가리지 않음", async ({ page }) => {
    await fixClock(page);
    for (const path of ["/", "/week", "/market", "/market/jeju-minsok"]) {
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
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const label = await page.evaluate(() => document.activeElement?.textContent?.trim());
      if (label === "장터") break;
    }
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/market$/);
  });

  test("물어보기: 데모 표시와 답변·확인한 정보·출처 칩", async ({ page }) => {
    await fixClock(page);
    await page.goto("/ask");
    await settle(page);
    await expect(page.getByText("데모", { exact: true }).first()).toBeVisible();
    await page.getByRole("textbox").fill("오늘 페트병 버려도 돼?");
    await page.keyboard.press("Enter");
    await expect(page.getByText("확인한 정보")).toBeVisible();
    await expect(page.getByText(/낼 수 (있는|없는) (날|시간)/)).toBeVisible(); // 서버는 실제 시각 기준
    await expect(page.getByText(/제주 배출 규칙/).first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/390-ask-answer.png`, fullPage: true });
  });
});
