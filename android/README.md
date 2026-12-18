# 제주 하루 안드로이드 앱 (TWA)

배포된 웹 https://jeju-haru.vercel.app/ 을 크롬 엔진으로 전체 화면에 띄우는 앱이에요. 웹 코드는 들어 있지 않아서, 웹을 배포하면 앱에도 바로 반영돼요. 앱 자체(이름·아이콘·색)를 바꿀 때만 새 태그(`v1.0.1` 등)를 올려 다시 빌드해요.

- 패키지명: `app.jejuharu` (바꾸면 다른 앱이 됨)
- 빌드: GitHub Actions `.github/workflows/android-release.yml` (이 컴퓨터에 JDK·Android SDK 필요 없음)
- 서명: GitHub Secrets `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`. 없으면 디버그 키로 서명(배포용 아님)
- 주소창 없는 전체 화면: 웹의 `public/.well-known/assetlinks.json`에 서명 키 SHA-256 지문이 있어야 함
- 로컬에서 열 때: Android Studio로 `android/` 폴더를 열면 됨(Gradle 9.6 이상). `keystore.properties`가 없으면 디버그 서명
