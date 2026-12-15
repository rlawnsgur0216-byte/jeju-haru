// 커밋 전에 "스테이징된 파일"에서 API 키·토큰처럼 보이는 문자열을 찾는다.
// 찾으면 커밋을 막는다. 값 자체는 화면에 출력하지 않는다(앞 4글자만).
import { execSync } from "node:child_process";

const PATTERNS = [
  { name: "Anthropic API 키", re: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: "OpenAI API 키", re: /sk-(?:proj-)?[A-Za-z0-9]{32,}/ },
  { name: "Google API 키", re: /AIza[0-9A-Za-z_-]{35}/ },
  { name: "GitHub 토큰", re: /gh[pousr]_[A-Za-z0-9]{30,}/ },
  { name: "AWS 액세스 키", re: /AKIA[0-9A-Z]{16}/ },
  { name: "개인 키", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    name: "환경변수에 값이 들어간 키",
    re: /^(?:AI_API_KEY|DATA_GO_KR_SERVICE_KEY|NEXT_PUBLIC_KAKAO_JS_KEY)[ \t]*=[ \t]*[^\s#]{8,}/m,
  },
  { name: "공공데이터 인코딩 키처럼 보이는 값", re: /[A-Za-z0-9%]{60,}(?:%3D%3D|==)/ },
];

const ALLOW_FILES = [/^package-lock\.json$/, /\.(png|jpg|jpeg|ico|woff2?)$/i];

function staged() {
  const out = execSync("git diff --cached --name-only --diff-filter=ACM", {
    encoding: "utf8",
  });
  return out.split("\n").map((s) => s.trim()).filter(Boolean);
}

const files = process.argv.includes("--all")
  ? execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean)
  : staged();

let found = 0;
for (const file of files) {
  if (ALLOW_FILES.some((re) => re.test(file))) continue;
  if (/^\.env(\..*)?$/.test(file) && file !== ".env.example") {
    console.error(`✖ ${file}: .env 파일은 커밋하면 안 돼요`);
    found++;
    continue;
  }
  let text;
  try {
    text = process.argv.includes("--all")
      ? execSync(`git show HEAD:"${file}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      : execSync(`git show :"${file}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    continue;
  }
  for (const { name, re } of PATTERNS) {
    const m = text.match(re);
    if (m) {
      console.error(`✖ ${file}: ${name} 의심 (${m[0].slice(0, 4)}…)`);
      found++;
    }
  }
}

if (found) {
  console.error(
    `\n비밀 값으로 보이는 것이 ${found}건 있어 커밋을 멈췄어요.\n` +
      "키는 .env에만 두세요. 이미 올라간 키라면 발급처에서 폐기하고 새로 받으세요.",
  );
  process.exit(1);
}
console.log(`✔ 비밀 값 검사 통과 (${files.length}개 파일)`);
