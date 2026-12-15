// npm install 때 자동으로 실행된다.
// 이 저장소 안에서만(전역 아님) 커밋 전 비밀 검사 훅을 켠다.
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";

if (!existsSync(".git")) {
  console.log("[setup-hooks] git 저장소가 아니라서 건너뜀");
  process.exit(0);
}
try {
  execSync("git config --local core.hooksPath .githooks", { stdio: "ignore" });
  console.log("[setup-hooks] 커밋 전 비밀 검사 훅 연결됨 (.githooks)");
} catch {
  console.log("[setup-hooks] 훅 연결 실패 — README의 문제 해결을 보세요");
}
