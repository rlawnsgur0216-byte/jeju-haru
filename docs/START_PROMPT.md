# 다른 컴퓨터·다른 Claude 계정에서 시작할 때 붙여 넣는 프롬프트

아래 상자 안의 내용을 그대로 복사해 Claude Code(데스크톱 앱 Code 탭, 이 프로젝트 폴더)의 첫 메시지로 보낸다.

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
