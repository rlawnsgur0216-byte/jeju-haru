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
1. 로그인 → 내 애플리케이션 → 애플리케이션 추가(이름: 제주 하루)
2. 앱 설정 → 플랫폼 → Web → 사이트 도메인에 `http://localhost:3000` 추가 (배포 후 Vercel 주소도 추가)
3. 제품 설정 → 카카오맵 → 사용 설정 ON
4. 앱 키 → **JavaScript 키** 복사 → `.env`의 `NEXT_PUBLIC_KAKAO_JS_KEY=`

## 4. AI 키 (Anthropic)
`.env`에 `AI_PROVIDER=anthropic`, `AI_API_KEY=`(수업에서 받은 키). `AI_MODEL`은 Claude가 공식 문서로 확인해 알려 드려요.

## 5. Vercel
1. vercel.com 가입(GitHub로 로그인) → Add New → Project → `jeju-haru` Import
2. Environment Variables에 위 4개 이름과 값을 직접 입력 → Deploy
3. 나온 주소를 카카오 Web 도메인에 추가
