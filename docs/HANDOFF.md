# HANDOFF — 다음 컴퓨터에서 이어 하기

마지막 갱신: 2026-12-16 (집 컴퓨터, Windows)

## 지금 상태
- Phase 0~1 끝, Phase 2(데이터·계산·단위 테스트 53개 통과), Phase 3 일부(화면 1 오늘, 2 주간, 3 장터, 장터 상세, 4 지도 틀) 완료.
- 화면 5 물어보기는 "준비 중" 안내 화면만 있음 → Phase 5에서 Agent로 교체.
- 기상청·카카오·AI 키는 아직 없음 → 날씨는 "데모 날씨"로 표시되고, 지도는 "키 연결 전" 안내가 나옴.
- GitHub 비공개 저장소: https://github.com/rlawnsgur0216-byte/jeju-haru (main 하나, 집 컴퓨터에서 첫 push 완료)
- 집 컴퓨터: gh 2.106.1 설치·로그인 완료. 학교 컴퓨터는 docs/SETUP.md 1번부터 해야 함.

## 다음에 할 일 (순서대로)
1. (학교 컴퓨터라면) gh 설치·로그인 → `git clone https://github.com/rlawnsgur0216-byte/jeju-haru.git` → README 5단계
2. 지도·주간·장터 화면 390px/1440px 스크린샷 비교와 수정 (오늘 화면은 390x844에서 탭바와 안 겹치는 것 확인함)
3. Phase 5: Agent(/api/agent, Anthropic SDK, 도구 4개, 데모 모드, 시나리오 테스트 6개) + 물어보기 화면
4. 키가 생기면 Phase 4: 기상청 실제 호출 검증(중기 regId 11G…, 코드표), 카카오 "클린하우스" 검색 결과 수 보고
5. Phase 6: Playwright 스크린샷, Lighthouse, 배포

## 확인 명령
npm install → npm run check(타입 검사 + 단위 테스트) → npm run dev
