# 제주 하루

한 달 살기처럼 제주에 잠시 머무는 사람(그리고 도민)이 매일 아침 여는 웹앱(PWA).
"오늘 바람은 괜찮은지, 오늘 뭘 버릴 수 있는지, 오늘 어디 장이 서는지"를 한 화면에서 보고, 궁금한 건 Agent에게 물어본다.

**배포 주소: https://jeju-haru.vercel.app** · QR 코드: [docs/qr/jeju-haru-qr-card.png](docs/qr/jeju-haru-qr-card.png) (`node scripts/make-qr.mjs`로 다시 만들 수 있음)

| 오늘 | 주간 | 장터 | 지도 | 물어보기 |
|---|---|---|---|---|
| ![오늘](docs/screenshots/390-today.png) | ![주간](docs/screenshots/390-week.png) | ![장터](docs/screenshots/390-market.png) | ![행사](docs/screenshots/390-events.png) | ![물어보기](docs/screenshots/390-ask-answer.png) |

## 기능
- **오늘**: 기상특보 알림 띠(있을 때만), 지금 날씨와 시간대별 기온·바람, 바람 체감 설명, 미세먼지·일출·일몰, "오늘의 한 줄", 오늘 낼 수 있는 쓰레기(누르면 클린하우스 위치 지도), 오늘 열리는 오일장, 지금 열리는 제주 행사, 오늘 가기 좋은 곳, 오늘 바다(물때)
- **주간**: 이번 주 정보만. 7일 날씨·바람, 다가오는 특보(있을 때만), 이번 주 나들이, 이번 주 배출(요일표), 이번 주 오일장, 다가오는 제주 행사, 이번 주 물때
- **장터**: 달력에 장 수를 점으로, 시장별 필터, 시장 상세(다가오는 장날, 시장 위치 지도·길찾기, 출처)
- **행사**: 앞으로 30일 제주 행사(한국관광공사), 지금 열리는 행사 · 이번 주에 시작 · 그 뒤에 시작
- **클린하우스 위치**(오늘 배출에서 열기): 내 위치(동의 후) 또는 고른 동네 기준 반경 500m 클린하우스(카카오 지도, 저장 안 함)
- **물어보기**: AI Agent(Gemini, 키가 없으면 데모)가 날씨·배출·장터·클린하우스 ·바다·하늘(특보·미세먼지·해·물때) 도구로 직접 확인하고 답함. 확인한 정보와 출처 칩을 함께 보여 줌

## Agent는 이렇게 동작해요
1. 질문이 서버(`/api/agent`)로 간다. AI 키는 서버에만 있다.
2. AI가 필요한 도구를 고른다: `get_weather`, `get_waste_rules`, `get_markets`, `find_cleanhouse`.
3. 도구는 `data/*.json`과 기상청 자료로 답을 만들고, 화면에는 "확인한 정보"로 한 줄씩 보인다.
4. AI는 그 결과만 근거로 답한다. 모르면 모른다고 하고, 정보가 모자라면 한 번에 하나씩 되묻는다.
5. 키가 없으면 데모 모드: 같은 도구를 부르고 정해진 문장으로 답하며 화면에 "데모"가 보인다.

시스템 프롬프트: [agent/system-prompt.md](agent/system-prompt.md) · 시나리오 테스트: [docs/AGENT_TESTS.md](docs/AGENT_TESTS.md)

## 지키는 것
- 비밀 값은 `.env`에만, 커밋 전 자동 검사(`.githooks/pre-commit`)
- 위치는 동의 후에만 쓰고 저장하지 않음, 대화 저장 안 함, 카카오 응답 저장 안 함
- 확인하지 못한 자료는 "확인 필요" — 출처는 [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)
- 날짜는 한국 시간 기준, 자정·월말·연말 경계 테스트

## 새 컴퓨터에서 시작 (5단계)
1. Node 26 설치 (nodejs.org) — `.nvmrc` 참고
2. `git clone <저장소 주소>` 후 폴더로 이동
3. `npm install` (커밋 전 비밀 검사 훅도 자동 연결)
4. `.env.example`을 `.env`로 복사하고 키 넣기(없으면 데모 모드) — [docs/SETUP.md](docs/SETUP.md)
5. `npm run dev` → http://localhost:3000

## 검사
- `npm run check` — 타입 검사 + 단위 테스트(날짜·배출·장터·날씨·Agent)
- `npm run e2e` — 화면 검사(375·390·1440px 가로 넘침, 콘솔 오류, 44px 터치 영역, 첫 화면, 오프라인, 키보드) + 스크린샷
- 처음 한 번 `npx playwright install chromium`

## 기술
Next.js(App Router) · TypeScript · Tailwind CSS · Gemini API(REST, 새 패키지 없음) · 기상청 API · 카카오 지도 · PWA · Vercel

이어서 할 일: [docs/HANDOFF.md](docs/HANDOFF.md) · 결정 기록: [docs/DECISIONS.md](docs/DECISIONS.md) · 배포: [docs/DEPLOY.md](docs/DEPLOY.md)
