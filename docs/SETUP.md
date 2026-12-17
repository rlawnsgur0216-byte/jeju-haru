# SETUP — 직접 해야 하는 계정 작업

키 값은 채팅에 쓰지 말고 프로젝트 폴더의 `.env`에만 넣으세요. `.env.example`을 복사해 `.env`로 만들면 돼요.

## 1. GitHub CLI 설치·로그인
1. PowerShell에서 `winget install --id GitHub.cli` 실행 → 터미널을 껐다 켜기
2. `gh auth login` → GitHub.com → HTTPS → Login with a web browser → 화면의 코드를 브라우저에 입력
3. 끝나면 Claude에게 "gh 로그인 했어"라고 말하기 → 비공개 저장소 `jeju-haru` 생성을 한 번 확인받고 진행

## 2. 공공데이터포털(data.go.kr)
1. 회원가입·로그인
2. "기상청_단기예보 조회서비스" 검색 → 활용신청 → 목적에 "개인 학습 프로젝트(웹앱)" → 신청
3. "기상청_중기예보 조회서비스"도 같은 방법으로 활용신청
4. 신청한 서비스 상세의 "서비스 정보" → **일반 인증키**(영문·숫자 64자 한 줄) 복사 → `.env`의 `DATA_GO_KR_SERVICE_KEY=` 뒤에 붙여넣기
(승인 후 실제 호출까지 1~2시간 걸릴 수 있어요)

## 3. 카카오 개발자(developers.kakao.com)
2026-12 콘솔 기준. **카카오맵 무료 쿼터는 계정에서 카카오맵을 처음 켠 앱 하나에만** 주어진다. 이 프로젝트는 이미 무료 쿼터가 있는 기존 앱("가든샐러드")의 JavaScript 키를 같이 쓴다(새 앱에서 켜면 지갑 연결·유료).
1. 로그인 → 위 메뉴 **앱** → 무료 쿼터가 있는 앱 선택
2. 왼쪽 **앱 → 플랫폼 키** → JavaScript 키의 ⋮ → **수정** → JavaScript SDK 도메인에 `http://localhost:3000`, `https://jeju-haru.vercel.app` 추가(기존 도메인은 그대로) → 저장 (완료, 2026-12-16)
3. **제품 설정 → 카카오맵**이 ON인지 확인
4. 같은 화면의 JavaScript 키를 `.env`의 `NEXT_PUBLIC_KAKAO_JS_KEY=`에 넣기 (브라우저에 보이는 키라 도메인 제한으로 보호)

## 4. AI 키 (Gemini)
1. https://aistudio.google.com 에 Google 계정으로 로그인 → **Get API key** → **Create API key**
2. `.env`의 `AI_API_KEY=` 뒤에 붙여 넣기(따옴표 없이). `AI_PROVIDER`·`AI_MODEL`은 비워 두면 gemini, gemini-3.8-flash.
3. 개발 서버를 껐다 켜면 물어보기의 "데모" 표시가 사라져요.
- 무료 등급은 입력 내용이 Google 서비스 개선에 쓰일 수 있어요(화면에 안내). 키는 채팅·코드·커밋에 쓰지 않아요.

## 5. Vercel
1. vercel.com 가입(GitHub로 로그인) → Add New → Project → `jeju-haru` Import
2. Environment Variables에 위 4개 이름과 값을 직접 입력 → Deploy
3. 나온 주소를 카카오 Web 도메인에 추가
