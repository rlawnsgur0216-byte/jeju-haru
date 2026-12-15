# 디자인 요약

원본: 프롬프트의 design_spec과 Figma 화면 5장(01 오늘, 02 주간, 03 장터, 04 지도, 05 물어보기).
원본 PNG는 이 폴더에 `01-today.png` … `05-ask.png` 이름으로 넣어 두면 비교하기 쉽다(아직 없음).
구현 화면: `docs/screenshots/` (Playwright로 390px에서 찍음, `npm run e2e`로 다시 찍을 수 있음).

## 토큰 (app/globals.css)
- 배경: bg-base `#F5F3EE`, bg-raised `#FFFFFF`, bg-sunken `#ECE9E1`
- 글자: ink-primary `#12181B`, ink-secondary `#566066`, ink-tertiary `#848E93`(아이콘·비활성 전용)
- 브랜드: sea `#0F4C5C` / sea-soft `#DCEBEE`, deep `#0C2A33`, citrus `#E8630A` / citrus-soft `#FCE8D6` / citrus-ink `#9A3F05`
- 상태: ok `#256A41`, warn `#8A5207`, risk `#A82F20` (+ 각 -soft)
- 모서리: 6·8·12·16·20·28px, 그림자: card·float
- 글꼴: Pretendard(본문), Inter(숫자, 고정폭 숫자)

## 규칙
- 390px 모바일 우선, 1440px에서는 왼쪽 소개 + 가운데 430px 앱 열.
- 첫 화면(오늘)은 스크롤 없이 날씨·배출·장·질문창이 보이고 탭바와 겹치지 않는다(자동 테스트).
- 터치 영역 44px 이상, 글자 대비 4.5:1 이상(자동 테스트·계산으로 확인).
- 그라데이션 금지(로딩은 단색 깜빡임).

## 원본과 다르게 한 곳 (이유는 docs/DECISIONS.md)
- 날씨 상태 말은 기상청 공식 용어(구름많음 등).
- 오늘 열리는 장은 한 줄로 합침, 거리 대신 지역명.
- 물어보기 기록 버튼은 "이번 대화의 질문" 목록(대화 저장 안 함).
- ink-tertiary는 대비가 3:1이라 글자에는 쓰지 않고 아이콘·비활성 날짜에만 씀.
- 오늘 화면 시간대별 강풍(10m/s 이상) 숫자는 진한 배경 위 대비를 위해 citrus-soft 알약 + citrus-ink 글자.
