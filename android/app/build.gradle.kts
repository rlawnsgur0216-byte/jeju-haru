import java.util.Properties

plugins {
    id("com.android.application")
}

// 서명 정보: (1) android/keystore.properties 파일 또는 (2) 환경 변수(GitHub Actions의 Secrets).
// 둘 다 없으면 릴리스 빌드도 디버그 키로 서명한다 → 저장소를 받은 사람도 오류 없이 빌드할 수 있다(배포용 아님).
// keystore.properties와 키 파일(*.p12, *.jks)은 .gitignore에 있어 올라가지 않는다.
val signing = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun secret(prop: String, env: String): String? = signing.getProperty(prop) ?: System.getenv(env)?.takeIf { it.isNotBlank() }

val storeFilePath = secret("storeFile", "KEYSTORE_FILE")
val hasReleaseKey = storeFilePath != null && file(storeFilePath).exists()

// 버전: Actions가 태그(v1.0.1)에서 계산해 -PversionName·-PversionCode로 넘긴다. 없으면 1.0.0 / 1
val appVersionName = (findProperty("versionName") as String?) ?: "1.0.0"
val appVersionCode = (findProperty("versionCode") as String?)?.toInt() ?: 1

android {
    namespace = "app.jejuharu"
    // API 37(Android 17): 2026-12 기준 SDK 저장소의 최신 정식 플랫폼이고 AGP 9.5가 지원하는 최대 수준
    compileSdk = 37

    defaultConfig {
        applicationId = "app.jejuharu"
        // 24(Android 7.0): 오래된 폰까지 받되, TWA를 여는 최신 크롬이 지원하는 범위
        minSdk = 24
        targetSdk = 37
        versionCode = appVersionCode
        versionName = appVersionName
    }

    signingConfigs {
        if (hasReleaseKey) {
            create("release") {
                storeFile = file(storeFilePath!!)
                storePassword = secret("storePassword", "KEYSTORE_PASSWORD")
                keyAlias = secret("keyAlias", "KEY_ALIAS")
                keyPassword = secret("keyPassword", "KEY_PASSWORD")
                // openssl로 만든 PKCS12 키 파일(.p12)
                storeType = secret("storeType", "KEYSTORE_TYPE") ?: "pkcs12"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (hasReleaseKey) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }
}

dependencies {
    // Google의 TWA 도우미(2026-12-18 확인 최신 안정판)
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
}
