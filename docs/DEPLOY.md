# 배포 (Vercel)

처음 연결은 계정이 필요한 일이라 직접 한다. 그다음부터는 main에 push하면 자동으로 다시 배포된다.

## 처음 한 번
1. https://vercel.com 에서 GitHub로 로그인
2. **Add New → Project** → `jeju-haru` 저장소 **Import**
3. Framework는 Next.js로 자동 선택된다. 다른 설정은 그대로 둔다.
4. **Environment Variables**에 아래 이름과 값을 넣는다(값은 각 사이트에서 받은 키, 채팅에 붙여 넣지 않기)
   - `AI_PROVIDER` = `anthropic`
   - `AI_API_KEY`
   - `AI_MODEL` (비우면 claude-opus-5-5)
   - `DATA_GO_KR_SERVICE_KEY`
   - `NEXT_PUBLIC_KAKAO_JS_KEY`
   키가 없는 항목은 비워 두면 그 기능만 데모로 동작한다.
5. **Deploy** → 나온 주소(예: `jeju-haru.vercel.app`)를 카카오 개발자 콘솔 → 앱 → 플랫폼 → Web 사이트 도메인에 추가
6. Node 버전: Vercel 프로젝트 설정 → General → Node.js Version에서 24 이상 선택(이 프로젝트는 24~26 지원)

## 배포 후 확인
- [ ] 다섯 화면이 열리고 탭바가 겹치지 않는다
- [ ] 날씨 옆에 "기상청"이 보인다(키를 넣었다면), 없으면 "데모 날씨"
- [ ] 물어보기 머리에 "데모"가 없다(키를 넣었다면)
- [ ] 폰에서 **홈 화면에 추가**: 아이폰 Safari → 공유 → 홈 화면에 추가 / 안드로이드 Chrome → ⋮ → 앱 설치
- [ ] 홈 화면 아이콘으로 열면 주소창 없이 열린다
- [ ] 비행기 모드에서 열면 오프라인 안내가 나온다
- [ ] Chrome 개발자 도구 → Lighthouse(모바일)로 성능·접근성·PWA 점수 확인
