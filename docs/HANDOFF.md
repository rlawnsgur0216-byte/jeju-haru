# HANDOFF — 다음 컴퓨터에서 이어 하기

마지막 갱신: 2026-12-16 (집 컴퓨터, Windows)

## 지금 상태
- Phase 0~3 끝(오늘·주간·장터·장터 상세·지도 틀). Phase 5 Agent 완료: `/api/agent`(Anthropic SDK, 도구 4개, 스트리밍, 데모 모드, 300자·분당 10회 제한)와 물어보기 화면.
- 다섯 화면 모두 390px·1440px에서 확인·수정함(주간 바람 색 통일, 배출 줄 정리, 날씨 실패 안내, 지도 키 없음 문구).
- 단위 테스트 65개 통과(Agent 시나리오 6개 포함). 시나리오 기록: docs/AGENT_TESTS.md
- 기상청·카카오·AI 키는 아직 없음 → 날씨 "데모 날씨", 지도 "키 연결 전", Agent "데모" 표시.
- GitHub 비공개 저장소: https://github.com/rlawnsgur0216-byte/jeju-haru (main 하나)
- 집 컴퓨터: gh 설치·로그인 완료. 학교 컴퓨터는 docs/SETUP.md 1번부터.

## 다음에 할 일 (순서대로)
1. (학교 컴퓨터라면) gh 설치·로그인 → `git clone https://github.com/rlawnsgur0216-byte/jeju-haru.git` → README 5단계
2. AI 키가 생기면: .env에 AI_API_KEY 넣고 docs/AGENT_TESTS.md의 6개 질문을 실제 모드로 다시 확인(유료 호출이라 먼저 물어볼 것)
3. 기상청·카카오 키가 생기면 Phase 4: 실제 호출 검증(중기 regId, 코드표), 카카오 "클린하우스" 검색 결과 수
4. Phase 6: Playwright 스크린샷, Lighthouse, 배포 (next build는 2026-12-16 통과, Agent 시스템 프롬프트 파일이 배포 묶음에 포함됨 확인)

## 확인 명령
npm install → npm run check(타입 검사 + 단위 테스트) → npm run dev
