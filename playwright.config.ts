import { defineConfig, devices } from "@playwright/test";

// 화면 검사: 키가 없는 데모 상태 기준. 시간은 테스트 안에서 고정한다.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  // 시험끼리 서로 기대지 않아 3개씩 나란히(약 2.2분 → 1분).
  fullyParallel: true,
  workers: 3,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "npm run dev",
    // 시험은 늘 데모 Agent로(실제 AI를 부르지 않고 답이 일정하게). .env에 키가 있어도 빈 값이 먼저라 덮이지 않는다.
    env: { AI_API_KEY: "", GEMINI_API_KEY: "" },
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
