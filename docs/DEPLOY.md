# 배포 (Vercel)

- 운영 주소: **https://jeju-haru.vercel.app** (2026-12-16 첫 배포, 키 없이 데모 모드)
- Vercel 프로젝트: `rlawnsgur0216-byte's projects / jeju-haru` (Hobby), GitHub 앱은 jeju-haru 저장소만 허용
- main에 push하면 자동 재배포. `jeju-haru-xxxx-....vercel.app` 같은 미리보기 주소는 Vercel 로그인이 필요해서 남에게는 운영 주소만 알려 준다.

처음 연결은 계정이 필요한 일이라 직접 한다. 그다음부터는 main에 push하면 자동으로 다시 배포된다.

## 처음 한 번 (완료)
1. https://vercel.com 에서 GitHub로 로그인
2. **Add New → Project** → `jeju-haru` 저장소 **Import**
3. Framework는 Next.js로 자동 선택된다. 다른 설정은 그대로 둔다.
4. **Environment Variables**에 아래 이름과 값을 넣는다(값은 각 사이트에서 받은 키, 채팅에 붙여 넣지 않기)
   - `AI_PROVIDER` = `gemini` (비워도 gemini)
   - `AI_API_KEY`
   - `AI_MODEL` (비우면 gemini-3.8-flash)
   - `DATA_GO_KR_SERVICE_KEY`
   - `NEXT_PUBLIC_KAKAO_JS_KEY`
   키가 없는 항목은 비워 두면 그 기능만 데모로 동작한다.
5. **Deploy** → 나온 주소(예: `jeju-haru.vercel.app`)를 카카오 개발자 콘솔 → 앱 → 플랫폼 → Web 사이트 도메인에 추가
6. Node 버전: Vercel 프로젝트 설정 → General → Node.js Version에서 24 이상 선택(이 프로젝트는 24~26 지원)

## 나중에 키 넣기
Vercel → jeju-haru → Settings → Environment Variables에 이름과 값을 넣고 → Deployments → 맨 위 배포의 ⋯ → Redeploy.

## 배포 후 확인 (2026-12-16 결과)
- 확인함: 7개 화면·API 모두 200, 보안 헤더, 데모 날씨·Agent 데모 답변·장터 도구, 일반 Chromium에서 서비스 워커 등록과 오프라인 열기
- Claude 앱 안 브라우저는 서비스 워커를 막아서 그 안에서는 오프라인 저장이 안 됨(사이트 문제 아님)

- [ ] 다섯 화면이 열리고 탭바가 겹치지 않는다
- [ ] 날씨 옆에 "기상청"이 보인다(키를 넣었다면), 없으면 "데모 날씨"
- [ ] 물어보기 머리에 "데모"가 없다(키를 넣었다면)
- [ ] 폰에서 **홈 화면에 추가**: 아이폰 Safari → 공유 → 홈 화면에 추가 / 안드로이드 Chrome → ⋮ → 앱 설치
- [ ] 홈 화면 아이콘으로 열면 주소창 없이 열린다
- [ ] 비행기 모드에서 열면 오프라인 안내가 나온다
- [ ] Chrome 개발자 도구 → Lighthouse(모바일)로 성능·접근성·PWA 점수 확인
