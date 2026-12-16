// 피그마 PNG(docs/design/0N-*.png)와 지금 앱 화면(tests/screenshots/latest/390-*.png)을 나란히 붙인 비교 이미지를 만든다.
// 사용: npm run e2e (앱 화면 최신화) → node scripts/compare-design.mjs → docs/design/compare/*.png
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const PAIRS = [
  ["01-today.png", "390-today.png", "오늘"],
  ["02-week.png", "390-week.png", "주간"],
  ["03-market.png", "390-market.png", "장터"],
  ["04-map.png", "390-map.png", "지도"],
  ["05-ask.png", "390-ask-answer.png", "물어보기"],
  ["06-market-detail.png", "390-market-detail.png", "장터 상세"],
];
const DESIGN = "docs/design";
const APP = "tests/screenshots/latest";
const OUT = "docs/design/compare";

const uri = (f) => "data:image/png;base64," + fs.readFileSync(f).toString("base64");
const ready = PAIRS.filter(([d, a]) => fs.existsSync(path.join(DESIGN, d)) && fs.existsSync(path.join(APP, a)));
for (const [d, a] of PAIRS) {
  if (!fs.existsSync(path.join(DESIGN, d))) console.log(`없음(피그마): ${DESIGN}/${d}`);
  else if (!fs.existsSync(path.join(APP, a))) console.log(`없음(앱 화면): ${APP}/${a} → npm run e2e 먼저`);
}
if (!ready.length) {
  console.log("비교할 짝이 없어요.");
  process.exit(0);
}
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 860, height: 900 } });
for (const [d, a, label] of ready) {
  await page.setContent(`<body style="margin:0;background:#E3DFD4;font:600 16px 'Malgun Gothic',sans-serif;color:#12181B">
  <div id="c" style="display:flex;gap:20px;padding:20px;align-items:flex-start;width:max-content">
    <figure style="margin:0"><figcaption style="margin-bottom:8px">피그마 · ${label}</figcaption><img src="${uri(path.join(DESIGN, d))}" style="width:390px;display:block"></figure>
    <figure style="margin:0"><figcaption style="margin-bottom:8px">지금 앱 · ${label}</figcaption><img src="${uri(path.join(APP, a))}" style="width:390px;display:block"></figure>
  </div></body>`);
  const out = path.join(OUT, d.replace(".png", "-compare.png"));
  await page.locator("#c").screenshot({ path: out });
  console.log(`만듦: ${out}`);
}
await browser.close();
