# HANDOFF — 다음 컴퓨터에서 이어 하기

마지막 갱신: 2026-12-21 저녁 (집 컴퓨터, 오늘 끝). 휴대폰 알림 설정·배포 완료, 홈 "오늘의 정보 | 오늘 할 일"(자동 채우기), 주간 단위·배출 문구 정리. 학교 첫 메시지: docs/prompts/2-작업시작.txt(12-21 갱신). 다음: 폰 시험 알림·12-22 오전 예약 알림 확인.

## 새 Claude에게 (먼저 읽기)
- 다른 컴퓨터에서 시작할 때 붙여 넣을 프롬프트: docs/prompts/1-설치하고받기.txt(프로젝트 없는 컴퓨터), docs/prompts/2-작업시작.txt(받은 폴더에서). 설명은 docs/START_PROMPT.md
- 이 파일 → CLAUDE.md → docs/DECISIONS.md 순서로 읽고 5줄 이내로 상태를 보고한다.
- 사용자 선호: 일상적인 결정은 묻지 말고 추천안대로 진행. CLAUDE.md의 "반드시 멈추고 묻는다" 항목(새 패키지, 계정·결제, 유료 API 호출 등)만 묻는다.
- 사용자 선호(2026-12-21): 지시가 사실·규칙(CLAUDE.md)·이미 내린 결정과 모순되거나 오류·오해를 만들면 그대로 실행하지 말고 먼저 이유와 대안을 말하고 묻는다(예: 규칙 기반 추천 루트에 "AI" 이름 붙이기 → 안 바꾸고 설명함).
- Claude 자동 기억은 컴퓨터·계정마다 따로라 이전 대화는 없다. 결정은 DECISIONS.md, 진행은 이 파일이 전부다.

## 지금 상태 (완성도 약 90%, 2026-12-18 피드백 반영)
- **2026-12-21 새벽(집) — 알림·오늘 할 일**: 관심 등록 알림 3일 전 → 하루 전. 홈 배출 카드는 자정에 날짜가 바뀌고 "21일 오후 3시부터 22일 오전 4시까지 배출 가능"(자정~4시엔 전날 품목 한 줄). 홈 입도일 카드 자리에 "오늘 | 오늘 할 일" 전환(components/MyTodoCard.tsx, lib/mytodo.ts, 기기 저장). 휴대폰 알림: lib/push/*(패키지 없이 RFC 8291·8292 구현), /api/push(켜기·끄기), /api/push/cron(vercel.json 매일 00:00 UTC), public/sw.js push 처리, 내 정보·알림 화면에 켜기 스위치(components/PushSettings.tsx). 설정 완료(2026-12-21): Supabase 006 + CRON_SECRET 해시 실행, Vercel 환경변수 3개, 재배포, 배포 사이트에서 cron 200 확인. 다른 컴퓨터에서는 .env가 없으니 키를 새로 만들면 안 됨(이미 켠 구독이 끊김) — 집 .env 값을 그대로 써야 함.
- **2026-12-19 새벽(집) — 긴 카드 간략히/펼쳐 보기**: 공통 버튼 components/MoreButton.tsx(기본 간략히, aria-expanded, 44px). 주간: 오일장은 날마다 한 줄 요약("거리·상세 보기"로 펼침), 다가오는 특보는 2줄·한 줄씩("자세히 보기"), 실내 추천 날 2일. 행사 카드 2개(오늘·주간), 오늘 가기 좋은 곳 3곳, 알림 묶음 3개·본문 2줄. 390px에서 오일장 754→309px. 장소 사진이 없는 곳(동네 카페·작은 오름)은 공공 자료에 사진이 없어 아이콘 유지(사용자 결정). KOPIS 키는 보류.
- **2026-12-19 아침 — 화면 정리**: 카드 맨 아래 "N개 더 보기"와 "출처 보기"를 한 줄로(components/MoreButton.tsx의 CardFooter; 지금 열리는 행사·오늘 가기 좋은 곳·이번 주 나들이·다가오는 특보, 각 약 44~48px 줄어듦). 장터 달력 아래 "점 개수 = 그날 열리는 장 수" 문구 삭제. 커뮤니티 상단 종류 칩(전체·행사·오일장·장소·일상) 삭제(검색으로 찾기). 글쓰기 "어떤 글인가요?"(일상·행사·오일장·장소 고르기) 삭제: 새 글은 모두 일상(free), 고치는 글은 원래 종류 유지(DB 칸 tag_type은 그대로).
- **2026-12-19 새벽 — e2e 화면 검사 62개 모두 통과**: 실제 화면 문제 2개 고침(커뮤니티 #태그 버튼 폭 44px 미만 → min-w-11, 내 정보 입도일 칸 max 날짜가 서버 HTML과 기기 시각이 달라 생기던 불일치 → 화면이 뜬 뒤 날짜로). 바뀐 화면에 맞춰 시험 문장 갱신(바람 "지금 …m/s", 일출·일몰 따로, 오일장 요약→펼침, 벨→알림은 시험용 특보로 다시 열기).
- **2026-12-18 저녁(집) — 비짓제주 연결**
  - VISITJEJU_API_KEY: 집 .env(사용자)와 Vercel(Secret, Production — 이름·종류는 Claude, 값은 사용자) 모두 넣음(2026-12-18 밤). 배포 사이트 /api/events의 extra에 '공식 안내·사진' 줄로 확인.
  - 비짓제주 행사 목록엔 날짜가 없어 행사를 더하지 않고, 같은 행사에 공식 상세 주소·사진만 붙임(로컬 17개 중 6개, 모두 맞는 짝 확인). 장소 사진은 관광공사에 없으면 비짓제주(매오름·궁대오름 등 확인). 코드 lib/photos/visitjeju.ts, 자료 data/visitjeju-source.json, 테스트 tests/unit/visitjeju.test.ts. 단위 337개 통과.
  - **관광공사 키 하루 한도 초과(코드 22)를 2026-12-18 저녁에 봄**: 같은 data.go.kr 키를 로컬·배포가 함께 써서 사진 검색이 한도를 다 씀 → 이날 장소 사진은 비짓제주로 대신 나옴. 자정에 풀림. 계속 모자라면 관광공사 운영계정 신청(사용자) 검토.
- **2026-12-18 오후~저녁(학교) — 마지막 커밋 a591762 뒤 인계 커밋**
  - 피드백 Phase(망가뜨리기·경쟁앱·2차) 모두 반영: 날짜 검증(toValidYmd), AI 예비특보·전제 바로잡기, 벨은 특보·관심만, 한국어 404, 320px, AI 300자, 검색 정렬·정답 카드·조건 줄(본 장소만), 풍속 표시 통일(남은 시간 최대 기준), 캘린더 구독(하트 누른 시장 장날만, 행사는 하나씩 .ics), 알림 화면 묶음, robots·sitemap, 입주 체크리스트(/start, 예시 2개), 배출 규칙 effective_from·14일 지남 안내, 공지 배너(data/notices.json).
  - 내 제주 설정: 퇴도일 없앰, 입도일만(1950-01-01~오늘+1년). 홈 '내 제주살이' 카드(1년 넘으면 '제주살이 N년째'). 글에 제주살이 경력 보이기/숨기기 → supabase/migrations/004_post_career.sql 사용자가 SQL Editor로 적용(Success).
  - 디자인: 브랜드 다섯 색만(감귤 #FF7B25·햇살 골드 #FFB326·바다 틸 #165B65·현무암 #2E383F·크림 #FAF7F0, app/globals.css 토큰). 로고·앱 아이콘은 사용자 시안대로(components/Logo.tsx, lib/icon.tsx). 홈 제목·시작 화면은 '제주 ᄒᆞ루'(옛한글 글꼴), 앱 이름은 '제주하루'. 검색 버튼은 돋보기 든 하르방(public/brand/harubang-search.webp). 탭바 선택=차콜+골드, 카드 제목 아이콘=오렌지, 진행 중 칩=골드 계열.
  - 커뮤니티 좋아요(댓글 없음): supabase/migrations/005_post_likes.sql 사용자가 SQL Editor로 적용(Success, 2026-12-18). 배포 사이트에 "좋아요 0개" 버튼, 로그아웃 상태에서 누르면 로그인 안내 확인. 로그인해서 누르기는 아직 확인 전. 검색 버튼은 렌즈+손잡이 돋보기 모양.
  - 출처 설명은 '출처 보기'로 접음(components/SourceNote.tsx): 가기 좋은 곳·행사·주간·알림·검색·정답 카드.
  - 동네 목록: 기상청 격자_위경도(2610) 그대로 제주 43개 읍면동 전체(일도2동 등 24곳 추가). 테스트가 43곳 공식 격자와 대조. 추자면 미세먼지는 한림읍 측정소.
  - 날씨 카드: 일출·일몰 두 줄, 미세먼지 실패는 '잠시 못 불러왔어요'(배포 직후 서버가 새로 켜지면 첫 요청이 실패할 수 있음).
  - 안드로이드: TWA 앱(android/, 패키지 app.jejuharu, .github/workflows/android-release.yml). GitHub 릴리스 v1.0.1(새 아이콘)에 APK — **정식 서명 키가 없어 시험용 서명**이라 주소창이 보이고, 새 버전은 지우고 다시 깔아야 함. QR: docs/qr/qr-apk-download.png(최신 APK), qr-web-open.png(웹), 다시 만들기 node scripts/make-qr.mjs <주소> <이름>.
  - 검사: npm run check 단위 329개 통과(학교 컴퓨터에서도 vitest 돌아감). **e2e는 오늘 못 돌림** — 제목 글자('제주 ᄒᆞ루'), 접힌 출처, 탭바 색, 동네 43곳 때문에 고칠 곳이 나올 수 있음.
- **2026-12-18 오후(집) 큰 개편**
  - 탭바: 오늘·주간·장·행사(/market ↔ /events 전환)·커뮤니티(/community)·내 정보(/me). 물어보기 탭은 없앰.
  - 떠 있는 돋보기 버튼(components/SearchFab.tsx, 끌어서 옮김) → 검색 화면(/search: 장터·행사·카카오 장소, 클린하우스 지도 링크) → 'AI에게 물어보기'(/ask).
  - AI: 일반 질문도 답함, 실시간 질문만 도구 강제(lib/agent/intent.ts), 행사 도구 get_events 추가. 로컬에서 '이번주 행사'·'고기국수 먹는 법'·'돌하르방' 답 확인.
  - 주간 순서: 날씨 → 배출(작게) → 행사 → 오일장 → 나들이 → 물때.
  - 내 정보 = 로그인 관리 + '내 기록'(글+사진 4장, 공유/나만 보기, 3칸 격자). 커뮤니티 = 공개 글 + 예시 글(공개 라이선스 사진). 코드: components/community/(PostCard·Composer·photos·Reviews), lib/community/samples.ts, data/sample-posts.json, public/samples/.
  - DB: supabase/migrations/003_inquiries.sql(문의 표·inquiry-photos 보관함)을 2026-12-18 학교에서 사용자가 SQL Editor로 적용함(Success). 로그인한 상태의 실제 문의 보내기는 아직 확인 전.
  - DB: supabase/migrations/002_posts_photos.sql을 Supabase SQL Editor에서 적용함. 로컬에서 사진 올리기→나만 보기→지우기(사진도 지워짐) 확인, 로그인 안 한 사람은 나만 보기 글·사진을 못 보는 것 확인.
  - 행사: 한국문화정보원 공연·전시 출처 코드 추가(lib/events/culture.ts). **사용자가 data.go.kr에서 '한국문화정보원_한눈에보는문화정보조회서비스'(15138937) 활용신청 필요** — 지금은 '등록되지 않은 서비스키(30)'라 화면에 '승인 대기'. 승인되면 응답 항목 이름 확인 후 data/culture-source.json verified:true.
  - 검사: 단위 211개, 화면(e2e) 57개 통과.
- **2026-12-17 밤 늦게(집) 화면 개편**: 지도 탭 → **행사 탭**(/events, 앞으로 30일). 클린하우스 지도는 오늘 배출 카드의 "클린하우스 위치"로 들어가는 하위 화면(/map, 뒤로 버튼). 오늘 배출은 낼 수 있는 품목만. 오늘 순서 날씨→배출→장→행사→가기 좋은 곳→바다. 주간은 이번 주 정보만(날짜 상세 삭제) + 이번 주 배출 요일표·이번 주 오일장. 검사 단위 179·화면 42 통과.
- **Gemini 키: 집 컴퓨터 .env에만 넣음(커밋 안 됨).** 물어보기 실제 답변 확인. 기본 모델 gemini-3.5-flash-lite(붐비면 3.1-flash-lite), 답이 도구 결과에 없는 숫자·장소를 말하지 못하게 검사(lib/agent/grounding.ts). 배포 사이트는 아직 데모 → 사용자가 Vercel 환경변수 AI_API_KEY에 직접 넣고 Redeploy 필요. 학교 컴퓨터 .env에도 직접 넣어야 함.
- **커뮤니티(후기) 1단계 만듦(2026-12-18, 집).** 행사 탭 위 '행사 | 후기' 전환(/events?tab=reviews), 카카오 로그인(/auth/callback), 추천 쓰기·고치기·지우기·신고(3건 자동 숨김), 내 정보(/me: 닉네임·내 글·로그아웃·탈퇴), 개인정보 처리방침(/privacy). DB 표·보안 규칙은 supabase/migrations/001_community.sql을 Supabase SQL Editor에서 적용함(로그인 안 한 사람은 읽기만 되고 쓰기·탈퇴 함수는 막히는 것 확인). 코드: lib/community/, components/community/, components/screens/MeScreen.tsx. 검사 단위 195·화면 55 통과.
  - **카카오 로그인 실제 확인 완료(localhost)**: 카카오 앱을 개인 개발자 비즈 앱으로 전환하고 이메일·사진을 선택 동의로 바꿔 해결. 로그인·글 쓰기·고치기·지우기·내 정보 동작 확인. 탈퇴는 실제 계정이 지워져서 시험 안 함.
  - **Vercel 환경변수 완료(2026-12-18)**: NEXT_PUBLIC_SUPABASE_URL·NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY(Config 종류, NEXT_PUBLIC_은 Secret으로 저장 불가)·AI_API_KEY(Secret)를 넣고 Redeploy. 배포 사이트 /api/agent가 {mode:live, provider:gemini}, 후기 탭에 카카오 로그인 버튼 확인. **남은 것**: 학교 컴퓨터 .env에도 같은 값, 개인정보 처리방침 운영자 연락처(사용자 결정), 카카오가 이미 선택 항목을 거절한 계정에 다시 동의를 물을 때 화면에 (필수)로 보이는지 확인. 배포 사이트 카카오 로그인 성공 확인(2026-12-18). 처음 넣은 AI_API_KEY 값이 틀려(API_KEY_INVALID) 다시 넣음. Vercel Redeploy 버튼은 이메일 본인 확인을 요구해서 main에 push로 배포. 배포 사이트 물어보기 실제 답 6개 확인(docs/AGENT_TESTS.md). 함수 지역을 서울(icn1)로 고정. 물때·대기질 시간 초과는 제공 기관 장애(이 컴퓨터에서도 무응답) → 나중에 다시 확인.
- **2026-12-17 밤 늦게(집)**: 오늘 화면에 "지금 열리는 제주 행사" 카드(진행 중인 행사만, 곧 끝나는 순). 주간 카드는 내일 이후 새로 시작하는 행사만 보여 두 화면이 겹치지 않음. 화면 오류 문구에 서버가 알려 준 이유를 그대로 보여 줌(components/hooks.ts).
  - **행사 API 상태:** 활용신청은 된 것으로 보임(이제 "승인 전 30"이 아님). 그런데 한국관광공사 KorService2가 **가짜 키로 불러도 똑같이 "01 어플리케이션 에러"**를 돌려줌 → 제공기관 서버 문제. 화면엔 "한국관광공사 서버에 일시적인 오류(코드 01)"로 표시. 내일 다시 /api/events 확인, 실제 응답이 오면 제주 코드 50·주소 확인 후 data/events-source.json verified:true.
  - **섬 배편은 완전히 삭제(사용자 결정).** 화면·서버(/api/sea의 ferry)·자료(data/sea-stations.json)·Agent 도구·테스트·docs/ferry-api-report.md. 물어보기는 배편 질문에 "제공하지 않아요, 터미널에 확인"으로 답함. 아래 옛 기록의 배편 이야기는 무시.
  - 검사: 단위 180개, 화면 37개 통과. 화면 검사는 행사도 데모로 고정(?simulate가 있으면 개발 중 데모 행사).
- **2026-12-17 학교(오늘 한 일, 커밋 ab8fe8b~18b78a3)**
  - 날씨 기준 통일: lib/weather/dayView.ts(오늘=지금 하늘+지금~자정 예보)를 홈·주간·물어보기가 같이 씀. 바람 문구는 lib/wind.ts describeWind(보이는 숫자로 문구 선택). 노형동·성산읍에서 세 화면 일치 확인(배포 사이트).
  - 오늘 가기 좋은 곳 카드(components/OutingToday.tsx, 날씨로 야외/실내, 카카오 실시간 검색, 저장 안 함). 오름은 관광명소(AT4) 안에서만 검색, 없으면 관광명소로 대체. 주간 나들이는 "피하면 좋은 날" 대신 "실내 추천 날".
  - 물어보기: Gemini로 전환(키만 넣으면 실제), 여러 주제 한 번에 답, "비 오는 날 실내" 같은 가정대로 답하고 show_nearby_places 도구로 답 아래 실제 장소 목록(카카오, 화면에서 검색).
  - 새로고침(되감기) 버튼: 날씨·바다·가기 좋은 곳·주간·지도·행사.
  - 지도: 같은 이름 재활용도움센터는 주소로 구분(lib/spots.ts, 30m 안만 중복으로 합침), 반경 넓히면 확대 수준도 맞춤. 시장 상세 뒤로 버튼은 들어온 화면으로(components/BackLink.tsx).
  - 장터 가까운 순·거리, 주간 날짜 누르면 그날 날씨·배출·장, 동네 검색창, 스티로폼 칩 홈에도 표시.
  - **다가오는 제주 행사 카드(주간, components/EventsCard.tsx, lib/events/, /api/events)**: 한국관광공사 TourAPI 행사정보조회. 2026-12-18 활용신청 승인, 실제 모드. 제주 코드 50·응답 항목 이름 확인됨(data/events-source.json verified:true).
  - 검사: 타입 검사 통과, 임시 실행기로 단위 테스트 대부분 통과. **vitest·e2e는 학교 컴퓨터에서 못 돌림 → 집에서 꼭.** 화면이 많이 바뀌어 e2e 고칠 곳이 나올 수 있음(홈 배출 카드 문장, 물어보기 데모 문구, 주간 상세·행사 카드).
- **새 기능(2026-12-16 밤, docs/prompts/3-기능추가.txt)**: 기상특보 띠(있을 때만), 바람 체감 설명, 미세먼지, 일출·일몰, 물때(만조·간조), 장터 상세 시장 위치 지도, 주간에서 배출·장터 중복 삭제. 서버 lib/sea/, 화면 components/sea.tsx, 자료 data/sea-stations.json·data/wind-scale.json, API /api/sea, Agent 도구 get_sea_sky.
- **공공 API 6개 활용신청 완료(2026-12-16 밤).** 특보·미세먼지·일출·일몰·물때는 실제 연결됨(조석 지점·측정소 이름 확인, verified:true). 섬 배편 API는 2026-12-17 기능째 삭제.
- 화면: 오늘·주간·장터·장터 상세·지도·물어보기·오프라인 완성(390·1440px, 로딩·빈·오류·오프라인 상태).
- 앱 이름 "제주 ᄒᆞ루"(아래아), 시작 화면(스플래시 약 1초, components/Splash.tsx), 날씨 로딩 동그라미(ui.tsx Spinner, 오늘·7일), 장터 달력 점 비상구 초록 #00A651(7ab2126). 배포 사이트 390px에서 네 가지 확인, e2e는 못 돌림.
- 발표 자료: https://jeju-haru.vercel.app/presentation (public/presentation/index.html, 20장).
- 지도 하단 목록: 손잡이·화살표 버튼으로 접고 펼 수 있음(eff890f). 배포 사이트 390px에서 접기·펼치기 확인, e2e는 학교 컴퓨터에서 못 돌림.
- 배포: https://jeju-haru.vercel.app — main에 push하면 자동 배포. QR 코드: docs/qr/jeju-haru-qr-card.png (휴대폰으로 열리는 것 확인).
- 날씨: 기상청 실제 연결(배포 사이트 포함). 지도: 카카오 실제 연결(기존 카카오 앱 "가든샐러드"의 JS 키, 무료 쿼터). "클린하우스" 이름 장소는 카카오에 거의 없어 목록은 주로 재활용도움센터.
- Agent(물어보기): **2026-12-17 Gemini로 전환(lib/agent/gemini.ts)** — AI_API_KEY에 Gemini 키만 넣으면 실제 모드(.env와 Vercel 둘 다). 키를 넣기 전까진 데모. (이전 기록) 데모 모드. AI 키는 만들었지만(교육용 계정, Console 개인 조직) 크레딧이 없어 잔액 부족 → 집 컴퓨터 .env에 주석으로 보관, Vercel에는 안 넣음. Gemini 무료 API로 바꾸는 안은 검토만(DECISIONS 참고).
- 화면 정리(2026-12-16 밤): 오늘 화면 질문창 삭제, 주간은 7일 보드 + 이번 주 나들이·다가오는 특보(있을 때만)·이번 주 물때 카드. 바람 설명은 2026-12-17에 "~정도예요"로 바꿈.
- 로딩 표시: API·지도·위치를 기다리는 모든 자리에 돌아가는 아이콘 + "~ 불러오는 중…".
- 검사: 단위 테스트 177개, 화면 검사 36개(Playwright) 통과(2026-12-17 밤, 집). 화면 검사는 /api/sea를 데모로 고정해서 돎. 키·토큰 커밋 전 자동 검사(.githooks/pre-commit).
- 데이터: 오일장 10곳(성산 추가)·배출 요일은 제주도청 공식 페이지로 확인됨. 제주 행사 출처도 2026-12-18 확인됨. 투명 페트병은 플라스틱류와 같은 날·전용 수거함으로 정리, 31일은 장을 비워 둠(2026-12-16 사용자 결정). 동네 좌표·고산 중기 코드·SKY/PTY 코드는 2026-12-16 기상청 활용가이드로 확인됨.
- 학교 컴퓨터 주의: 보안 정책(Application Control)이 vitest 부품을 막아 단위 테스트가 안 돌아감. 오후에 node_modules 파일이 디스크 손상으로 깨져 새로 설치했더니, 이번엔 Next.js 실행 파일(swc)도 막혀 dev 서버·e2e가 안 됨(타입 검사만 가능). 관리자에게 디스크 검사(chkdsk)와 허용 요청 필요.
- 집에서 확인함(2026-12-16 밤): 학교 변경 뒤 npm run check 68개·npm run e2e 26개 통과. 고친 것: 페트병만 "확인 필요"(unverified_items), 지도 핀 누르는 영역 44px, 오후에 오늘 최고·최저가 '–'로 비던 문제(오늘 02시 발표 보충). 스플래시는 e2e 스크린샷에 안 찍힘.
- GitHub 저장소(2026-12-16부터 **공개**, 중간평가 제출용): https://github.com/rlawnsgur0216-byte/jeju-haru (main 하나). 초기 커밋 9개 작성자에 개인 Gmail이 보이는 것은 사용자에게 알리고 공개함.

## 커밋 작성자 (중요)
Vercel 무료 플랜은 저장소 주인이 아닌 계정의 커밋 배포를 막는다. 커밋은 항상 이렇게 한다(전역 설정은 바꾸지 않음):
`git -c user.name="rlawnsgur0216-byte" -c user.email="270713734+rlawnsgur0216-byte@users.noreply.github.com" commit ...`

## 학교 컴퓨터 첫 준비 (한 번만, 1-설치하고받기.txt 프롬프트가 아래를 대신 해 줌)
1. Node.js 26 설치(nodejs.org, `.nvmrc` 참고), Git 설치
2. GitHub CLI: `winget install --id GitHub.cli` → 터미널 재시작 → `gh auth login`(GitHub.com → HTTPS → 브라우저) — **rlawnsgur0216-byte** 계정으로 로그인
3. `gh repo clone rlawnsgur0216-byte/jeju-haru` → 폴더로 이동
4. `npm install` → `npx playwright install chromium`
5. `.env.example`을 `.env`로 복사. 키는 깃에 없으니 필요하면 다시 넣는다(없어도 데모로 동작, 디자인 작업에는 없어도 됨):
   - `DATA_GO_KR_SERVICE_KEY`: data.go.kr 로그인 → 기상청_단기예보 조회서비스 → 서비스 정보의 일반 인증키
   - `NEXT_PUBLIC_KAKAO_JS_KEY`: developers.kakao.com → 앱 "가든샐러드" → 앱 → 플랫폼 키 → JavaScript 키
   - `AI_API_KEY`: Google AI Studio의 Gemini API 키(넣으면 물어보기 실제 모드, 비우면 데모)
6. `npm run check` → `npm run dev` → http://localhost:3000

## 다음에 할 일 (순서대로)
- **[다음 1순위, 2026-12-21 집 저녁 정리]**
  1. 폰에서 내 정보 → 휴대폰 알림 → "시험 알림 보내기"로 알림이 오는지(집에서 미확인). 안 오면 폰 알림 허용·아이폰은 홈 화면 앱인지.
  2. 2026-12-22 오전 예약 알림: Vercel Logs의 [push/cron] 숫자(devices·sent) 확인. 관심 일정이 하루 전이 아니면 devices 0이 정상.
  3. 학교 .env엔 알림 키가 없음 — **알림 키 새로 만들지 말 것**(구독이 끊김). 학교 dev 서버에서 스위치가 "준비 안 됨"인 건 정상. push-setup.local.sql은 집 컴퓨터에만 있음(이미 실행 끝).
  4. "오늘 할 일" 탭 유지 여부는 사용자가 며칠 써 보고 결정.
  5. 안 쓰는 파일(components/AskBar.tsx, components/TodayTodo.tsx, lib/todo.ts의 buildTodo) 정리는 사용자에게 먼저 묻기. KOPIS는 보류(사용자가 말할 때까지).
- **[다음 1순위, 2026-12-18 학교 저녁 정리]**
  1. 집에서 npm run e2e → 깨진 화면 검사 고치기(위 '검사' 참고).
  2. (완료 2026-12-18 집) 비짓제주 키 넣기 — 날짜가 없어 공식 안내·사진 보강으로만 씀(DECISIONS 참고).
  3. 정식 서명 키(선택): 키 저장소 만들기 → GitHub Secrets 4개(KEYSTORE_BASE64·KEYSTORE_PASSWORD·KEY_ALIAS·KEY_PASSWORD) → 지문을 public/.well-known/assetlinks.json에 → 태그 v1.0.2 push. 그래야 주소창 없는 전체 화면·덮어 업데이트. 키는 저장소 밖에 백업.
  4. 폰에서 확인: 앱 지우고 QR로 v1.0.1 설치(새 아이콘), 글쓰기 경력 표시, 동네 43곳.
- **[예정: 집에서, 2026-12-18 학교에서 정함] 제주 콘텐츠 늘리기(키가 필요해 집에서)**
  1. 비짓제주 키 넣기: 사용자가 키를 이미 발급받음. Vercel → jeju-haru → Settings → Environment Variables에 `VISITJEJU_API_KEY`(Production·Preview·Development) 저장 → Deployments에서 Redeploy. 집 .env에도 `VISITJEJU_API_KEY=` 한 줄. 키는 채팅·코드에 쓰지 않음.
  2. 넣은 뒤 Claude가: 키를 드러내지 않는 임시 경로로 실제 응답·항목 이름·사진 이용 조건 확인(활용가이드 PDF를 docs/에 넣어 두면 좋음, 확인 뒤 임시 경로 삭제) → 행사 목록에 비짓제주 축제·행사·공연·전시 붙이기(중복 합치기 그대로, '다른 지역 교육생 모집'·할인 광고 거르기) → 행사 탭을 축제·행사/공연/전시/체험으로 골라 보기 → '오늘 가기 좋은 곳' 오름 사진에도 비짓제주 사진. .env.example에 이름 추가. 비교 기준: 12월 비짓제주 축제·행사 목록 약 55건 vs 앱 17건.
  3. KOPIS(공연예술통합전산망) 키 신청(PC만, 1인 1개, 메일로 옴): https://www.kopis.or.kr/por/cs/openapi/openApiInfo.do?menuId=MNU_00074 → [인증키 발급신청]. 개발자가이드·공통코드(제주 지역 코드) 파일을 docs/에 넣기. 키는 Vercel에 `KOPIS_API_KEY`. 화면에 출처 표시 필수("출처: (재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)").
  4. 직접 정리 행사(data/curated-events.json): API에 없는 마을 축제·해마다 열리는 행사를 사용자가 채움(source_url·verifiedAt 필수).
- **[다음 1순위, 2026-12-18 저녁 정리]**
  1. 공연·전시 출처: 사용자가 data.go.kr '한국문화정보원_한눈에보는문화정보조회서비스'(15138937) 활용신청(2026-12-18 저녁엔 포털 점검 503으로 아직 못 함). 승인 뒤 서버 쪽에서 period2를 불러 응답 항목 이름(title·startDate·endDate·place·realmName·area·seq)이 lib/events/culture.ts와 맞는지 확인 → 맞으면 data/culture-source.json verified:true, 다르면 culture.ts 고치고 tests/unit/culture.test.ts 갱신. 화면 '행사·공연·전시'에 공연·전시가 섞여 나오는지, 출처 줄 '승인 대기'가 'n개 함께 보여요'로 바뀌는지 확인.
  2. 배포 사이트(https://jeju-haru.vercel.app) 폰 점검: 탭 5개, 돋보기 버튼 끌기·검색·AI 대화, 주간 순서, 내 기록 사진 올리기(공유/나만 보기)·지우기, 커뮤니티 예시 글. 문제 나오면 고치기.
  3. 학교 컴퓨터 .env에 키가 없으면 데모로 동작(정상). 실제 로그인·사진 시험은 배포 사이트에서.
  4. 비짓제주 오픈API: 신청 페이지 https://www.visitjeju.net/kr/visitjejuapi 확인, 키 발급 완료(2026-12-18). 적용은 위 [예정: 집에서] 참고.
  5. 쓰지 않게 된 파일(components/AskBar.tsx 등) 정리는 커밋된 파일 삭제라 사용자에게 먼저 묻기.
- (완료 2026-12-17 밤, 집) 학교 작업 받아 npm run check 177개·e2e 36개 통과. 지도 화면이 날짜를 서버에서 계산해 휴대폰 날짜와 어긋나던 문제(화면 다시 그려짐) 고침.
- **물어보기가 느림(2026-12-18 잼):** 모델 한 번 2~9초(구글 쪽 부하, 생각 수준 LOW·MINIMAL 차이 1초 안팎이라 그대로), 바다 도구는 제공 기관이 안 될 때 8초 기다림 → 실패한 자료는 2분 동안 다시 부르지 않게 고침. 남은 느림은 구글 응답 시간.
- **2026-12-18 점검:** 390px·1440px에서 10개 화면 가로 넘침 없음, 누르는 영역 44px 미만은 물어보기 입력칸(23px)뿐이라 고침(칸 전체 높이로, 키보드 초점 테두리 추가). 개인정보 처리방침에 문의·운영 항목(GitHub 문의 게시판, 개인정보 적지 말라는 안내) 추가.
- **제주 행사(완료 2026-12-18):** TourAPI 활용신청 승인, 배포 사이트 /api/events mode:live 확인. 제주 코드 50 맞음(2026년 제주 행사 27건 모두 제주 주소), events-source.json verified:true. 다만 12-18 이후 시작·진행 중인 제주 행사가 TourAPI에 아직 없어 화면은 "행사가 없어요"(실제 자료 그대로).
- (완료 2026-12-18) 장날 D-배지(시장 상세 다가오는 장날, 장터 달력 고른 날, 오늘 "다음 장"), 시장 상세 전화 걸기·주소 복사(카카오 검색 결과, 저장 안 함), 클린하우스 지도가 내 위치와 핀이 모두 보이게 맞춤(위 제목·아래 목록 높이를 재서 여백).
0. **(구현·활용신청 완료 2026-12-16) 기능 추가.** 섬 배편은 2026-12-17 삭제. 에어코리아 개발계정은 하루 500회라 사용자가 늘면 운영계정 신청(심의) 필요.
1. (종료 2026-12-16) 피그마 작업은 끝냄. 디자인을 고칠 땐 코드에서 직접(docs/design/README.md 기준). PNG가 생기면 `npm run design:compare`로 비교 가능.
2. (완료 2026-12-16) 배출 요일·오일장 공식 출처 확인. 상시 배출 시범은 무산돼 현행 요일표 유지. 투명 페트병은 플라스틱류와 같은 날·전용 수거함으로 정리, 31일은 공식 확인이 없어 장을 비워 둠(사용자 결정).
3. 폰 실사용 확인(사용자), Chrome Lighthouse 점수 기록(사용자).
4. **AI(집 데스크탑에서, 사용자):** Gemini 키를 Google AI Studio에서 만들어 집 .env의 AI_API_KEY와 Vercel 환경 변수 AI_API_KEY에 넣고 Redeploy → 물어보기에서 "데모"가 사라지는지, docs/AGENT_TESTS.md 6개가 실제 모드로 맞게 답하는지 확인. 코드는 준비됨(lib/agent/gemini.ts, 2026-12-17).
5. (완료 2026-12-16) 기상청 활용가이드 첨부 파일로 고산 중기 코드(11G00501=고산), 19개 동네 좌표(격자 위경도 목록), SKY·PTY 코드 확인. 격자 계산이 공식 격자와 19곳 모두 같음(tests/unit/locations.test.ts).

## 확인 명령
npm install → npm run check(타입 검사 + 단위 테스트) → npm run dev → npm run e2e(화면 검사)
