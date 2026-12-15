# 제주 하루

제주에 머무는 사람이 매일 아침 여는 웹앱(PWA): 오늘의 날씨·바람, 오늘 배출, 오늘 열리는 장, 7일 보기, 장터 달력, 클린하우스 지도, Agent 물어보기.

## 새 컴퓨터에서 시작 (5단계)
1. Node 26 설치 (nodejs.org) — `.nvmrc` 참고
2. `git clone <저장소 주소>` 후 폴더로 이동
3. `npm install` (커밋 전 비밀 검사 훅도 자동 연결)
4. `.env.example`을 `.env`로 복사하고 키 넣기(없으면 데모 모드) — docs/SETUP.md
5. `npm run dev` → http://localhost:3000

검사: `npm run check` (타입 검사 + 단위 테스트). 이어서 할 일은 docs/HANDOFF.md.

## 데이터 출처
- 날씨: 기상청 단기·중기예보(공공데이터포털, 공공누리 제1유형 출처표시)
- 배출 요일·오일장: data/*.json (각 항목에 source_url, last_verified, verified)
- 지도: 카카오 지도(응답은 저장하지 않음)
