// 제주 하루 안드로이드 앱(TWA): 배포된 웹(https://jeju-haru.vercel.app/)을 크롬 엔진으로 전체 화면에 띄우기만 한다.
// 웹 코드는 앱 안에 넣지 않는다. 웹을 배포하면 앱에도 바로 반영된다.
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "jeju-haru"
include(":app")
