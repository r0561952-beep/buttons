plugins {
    id("com.android.application")
}

// Release signing comes from environment variables so the keystore never lands in git:
// MEME_KEYSTORE (path), MEME_KEYSTORE_PASSWORD, MEME_KEY_ALIAS, MEME_KEY_PASSWORD.
val keystorePath: String? = System.getenv("MEME_KEYSTORE")

android {
    namespace = "com.memebuttons.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.memebuttons.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }

    signingConfigs {
        if (keystorePath != null) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("MEME_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("MEME_KEY_ALIAS")
                keyPassword = System.getenv("MEME_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (keystorePath != null) signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // The web app in ../web is the whole UI; ship it as-is in the APK assets.
    sourceSets["main"].assets.srcDirs("../../web")

    lint {
        checkReleaseBuilds = false
    }

    androidResources {
        noCompress += "mp3"
    }
}
