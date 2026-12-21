# 다른 컴퓨터·다른 Claude 계정에서 시작하는 프롬프트

프롬프트는 두 개예요. 각각 따로 된 파일도 있어요: docs/prompts/1-설치하고받기.txt, docs/prompts/2-작업시작.txt (파일을 열고 Ctrl+A → Ctrl+C로 통째로 복사). **1단계**는 프로젝트가 아직 없는 컴퓨터에서 프로그램 설치와 프로젝트 받기를 하는 프롬프트이고, **2단계**는 받은 폴더에서 작업을 이어 가는 프롬프트예요. 집 컴퓨터에서 이어 할 때는 docs/prompts/3-집-작업시작.txt(학교에서 마지막으로 갱신)를 쓰세요.

이 파일을 학교 컴퓨터에서 여는 방법: 브라우저로 https://github.com 에 rlawnsgur0216-byte 계정으로 로그인 → 오른쪽 위 프로필 → Your repositories → **jeju-haru** → **docs** 폴더 → **START_PROMPT.md**. 각 상자 오른쪽 위의 복사 버튼을 누르면 상자 안 내용이 복사돼요.

## 1단계: 설치하고 받기
Claude 데스크톱 앱 → Code 탭에서 폴더는 **바탕화면(Desktop)**을 고르고, 아래 내용을 첫 메시지로 보내요.

```
나는 코딩 경험이 없어. 이 학교 컴퓨터(Windows)에서 내 GitHub 비공개 저장소 "제주 하루" 프로젝트를 받아 이어서 작업할 수 있게 준비해 줘. 명령은 네가 직접 실행하고, 내가 해야 하는 일(로그인, 승인 창)은 어디서 무엇을 누를지 쉬운 한국어로 하나씩 알려 줘.

[내 정보]
- GitHub 계정: rlawnsgur0216-byte
- 저장소: https://github.com/rlawnsgur0216-byte/jeju-haru (비공개, 브랜치 main 하나)
- 받을 위치: 바탕화면의 "제주하루" 폴더 (즉 $HOME\Desktop\제주하루)

[1. 프로그램 확인과 설치]
- git --version, node --version, gh --version 으로 이미 있는지 먼저 확인해.
- 없는 것만 winget으로 설치해. 이 세 가지는 내가 설치를 허락한 거야.
  - Git: winget install --id Git.Git -e --source winget
  - Node.js: winget install --id OpenJS.NodeJS.LTS -e --source winget (이 프로젝트는 Node 24 이상 27 미만이 필요해. 설치 뒤 버전 확인)
  - GitHub CLI: winget install --id GitHub.cli -e --source winget
- 설치 직후 명령을 못 찾으면 PATH가 아직 반영 안 된 거야. 새 PowerShell 창이 필요하면 알려 주고, 그동안은 C:\Program Files\Git\cmd\git.exe, C:\Program Files\nodejs\, C:\Program Files\GitHub CLI\gh.exe 같은 전체 경로로 진행해.
- winget이 없거나 관리자 권한 때문에 막히면 멈추고 이유와 대안(학교에 이미 깔린 것 쓰기, 직접 설치 파일 받기 등)을 알려 줘. 다른 프로그램은 설치하지 마.

[2. GitHub 로그인]
- gh auth status 로 이미 로그인됐는지 확인해. 다른 계정으로 로그인돼 있으면 알려 줘(남의 계정은 로그아웃하지 말고 나한테 물어봐).
- 로그인이 필요하면 gh auth login --hostname github.com --git-protocol https --web 을 내가 볼 수 있는 터미널에서 실행하고, 화면의 8자리 코드와 브라우저에서 할 일을 알려 줘. 나는 rlawnsgur0216-byte 계정으로 승인할게. 비밀번호나 코드는 내가 직접 입력해.
- 끝나면 gh auth setup-git 을 실행하고 gh auth status 로 rlawnsgur0216-byte 로그인을 확인해.

[3. 프로젝트 받기]
- 바탕화면에 "제주하루" 폴더가 이미 있으면 덮어쓰지 말고 멈춰서 알려 줘.
- 없으면 gh repo clone rlawnsgur0216-byte/jeju-haru "$HOME\Desktop\제주하루" 로 받아.
- 받은 폴더에서 git log --oneline -3 과 git status 로 최신 커밋이 받아졌는지 보여 줘.

[4. 실행 준비]
- 받은 폴더에서 npm install, npx playwright install chromium, npm run check 를 순서대로 실행하고 결과(테스트 몇 개 통과)를 알려 줘.
- .env는 만들지 마. 키는 GitHub에 없고, 없어도 데모 모드로 동작해. git config --global 같은 전역 설정은 바꾸지 마.

[5. 마무리]
- 마지막에 이렇게 안내해 줘: "Claude 앱 Code 탭에서 새 세션을 바탕화면\제주하루 폴더로 열고, 아래 2단계 프롬프트를 보내세요."
- 그리고 받은 폴더의 docs/prompts/2-작업시작.txt 내용을 그대로 보여 줘서 내가 복사할 수 있게 해.
```

## 2단계: 작업 이어 가기
Claude 앱 Code 탭에서 **바탕화면\제주하루** 폴더로 새 세션을 열고, 아래 내용을 첫 메시지로 보내요.

```
집 컴퓨터에서 하던 "제주 하루" 작업을 학교 컴퓨터(다른 Claude 계정)에서 이어서 해. 이전 대화 기억은 없으니 저장소 문서가 전부야.

1) 세션 시작 절차
- git status → git pull --rebase(충돌 나면 멈추고 설명) → CLAUDE.md, docs/HANDOFF.md, docs/DECISIONS.md를 읽어.
- 이 컴퓨터에 node_modules가 없으면 npm install, 화면 검사용으로 npx playwright install chromium까지 해.
- npm run check(타입 검사 + 단위 테스트)를 실제로 돌리고 결과를 포함해서 5줄 이내로 상태 보고해.

2) 작업 방식
- 나는 코딩 경험이 없어. 쉬운 한국어로 말하고, 결정이 필요하면 추천안과 이유를 먼저 말해.
- 일상적인 결정은 묻지 말고 추천안대로 진행해. CLAUDE.md의 "반드시 멈추고 묻는다" 항목(목록 밖 패키지 설치, 커밋된 파일 삭제, 계정 생성, 유료 API 호출, 깃 기록 변경, 전역 설정 변경 등)만 물어봐.
- 커밋은 반드시 HANDOFF.md의 "커밋 작성자" 방식(git -c user.name=... -c user.email=... commit)으로 해. git config --global은 바꾸지 마. 다른 작성자로 커밋하면 Vercel 배포가 막혀.
- 내가 "좋아", "확인했어"라고 하면 커밋하고 push해. main 브랜치 하나, force push 금지.
- 키·토큰은 채팅·코드·커밋 어디에도 쓰지 마. .env가 없어도 데모 모드로 동작하니 키가 필요한 작업이 아니면 그냥 진행해. 키가 필요하면 .env.example을 .env로 복사만 해 주고, 값은 내가 직접 넣을게.

3) 오늘 할 일
- 1순위: 피그마 디자인 반영. 내가 docs/design/에 PNG(01-today.png, 02-week.png, 03-market.png, 04-map.png, 05-ask.png …)를 넣거나 피그마 프레임 링크를 주면 HANDOFF.md "다음에 할 일" 1번 순서대로 진행해.
  - 지금 화면(390px)과 나란히 비교해 차이 목록을 먼저 보여 주기
  - 토큰(app/globals.css)부터 맞추고 화면별로 수정
  - npm run check와 npm run e2e로 확인
  - 비교 스크린샷 보여 주기
  - 피그마 MCP는 한도가 있으니 숫자가 애매한 곳만 확인
  - 새 기능이 보이면 먼저 묻기
  - 글자 대비 AA, 터치 44px, 탭바 겹침 기준과 "확인 필요" 표시는 유지
- 디자인 파일이 아직 없으면 HANDOFF.md 2번(배출 요일·오일장 공식 출처 확인)을 먼저 진행해.

4) 끝낼 때
내가 "오늘 끝"이나 "컴퓨터 옮길게"라고 하면 다음 순서로 해.
- HANDOFF.md와 docs/dev-log/오늘날짜.md 갱신(제출용 "오늘 한 일 3줄" 포함)
- 커밋 → push → 원격 반영 확인
- "다음 컴퓨터에서 할 일" 한 줄 말하기
```

## 학교에서 작업을 마칠 때
1. Claude에게 "오늘 끝"이라고 말해요. Claude가 기록을 정리하고 GitHub에 올려요.
2. 공용 컴퓨터라면 PowerShell에서 gh auth logout 을 실행해 GitHub에서 로그아웃해요.
