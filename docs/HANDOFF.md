# HANDOFF — 다음 컴퓨터에서 이어 하기

마지막 갱신: 2026-12-16 (집 컴퓨터, Windows)

## 지금 상태
- Phase 0~3 끝(오늘·주간·장터·장터 상세·지도 틀). Phase 5 Agent 완료: `/api/agent`(Anthropic SDK, 도구 4개, 스트리밍, 데모 모드, 300자·분당 10회 제한)와 물어보기 화면.
- 다섯 화면 모두 390px·1440px에서 확인·수정함(주간 바람 색 통일, 배출 줄 정리, 날씨 실패 안내, 지도 키 없음 문구).
- Phase 6 대부분 끝: 화면 자동 검사 26개(375·390·1440px) 통과, 글자 대비·터치 영역 수정, 보안 점검, next build 통과, 문서(DATA_SOURCES·DEPLOY·design/README·README 발표용).
- 단위 테스트 65개 통과(Agent 시나리오 6개 포함). 시나리오 기록: docs/AGENT_TESTS.md
- 기상청·카카오 키: 집 컴퓨터 .env에 넣고 실제 날씨·지도 확인(2026-12-16). 카카오는 기존 앱 "가든샐러드"의 JS 키(무료 쿼터) 사용. Vercel 환경 변수 2개(기상청 Secret, 카카오 Config) 넣음. AI 키는 만들었지만 크레딧 없음(잔액 부족) → .env에 주석으로 보관, Agent는 "데모".
- 학교 컴퓨터는 .env가 없으니 키를 다시 넣어야 함(키는 깃에 안 올라감).
- 배포: https://jeju-haru.vercel.app (Vercel, main push 때 자동 재배포, 지금은 키 없이 데모 모드)
- GitHub 비공개 저장소: https://github.com/rlawnsgur0216-byte/jeju-haru (main 하나)
- 집 컴퓨터: gh 설치·로그인 완료. 학교 컴퓨터는 docs/SETUP.md 1번부터.

## 커밋 작성자 (중요)
`git -c user.name="rlawnsgur0216-byte" -c user.email="270713734+rlawnsgur0216-byte@users.noreply.github.com" commit ...` — 다른 이메일이면 Vercel이 배포를 막는다.

## 다음에 할 일 (순서대로)
1. (학교 컴퓨터라면) gh 설치·로그인 → `git clone https://github.com/rlawnsgur0216-byte/jeju-haru.git` → README 5단계
2. AI 크레딧(또는 교육용 조직 초대)이 생기면: .env의 `# AI_API_KEY=` 주석을 풀고 빈 줄 지우기 → docs/AGENT_TESTS.md 6개 질문을 실제 모드로 확인(유료라 먼저 물어볼 것) → Vercel에 AI_API_KEY(Secret) 추가 후 Redeploy. 키 만료일 확인
3. Vercel 환경 변수에 DATA_GO_KR_SERVICE_KEY, NEXT_PUBLIC_KAKAO_JS_KEY 넣고 Redeploy(직접). 고산 중기기온 코드(11G00501)는 기상청 활용가이드 코드표로 최종 확인
4. 폰에서 배포 주소 열고 홈 화면 추가 확인, Chrome 개발자 도구 Lighthouse 점수 기록. 키가 생기면 Vercel 환경 변수에도 넣고 Redeploy(docs/DEPLOY.md)
5. 원본 디자인 PNG를 docs/design/에 넣으면 화면과 나란히 비교

## 확인 명령
npm install → npm run check(타입 검사 + 단위 테스트) → npm run dev → npm run e2e(화면 검사, 처음엔 npx playwright install chromium)
