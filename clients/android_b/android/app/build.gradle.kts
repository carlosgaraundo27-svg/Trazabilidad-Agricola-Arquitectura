import org.gradle.api.GradleException
import java.io.File
import java.security.KeyStore

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

fun readSetting(name: String): String? =
    (project.findProperty(name)?.toString() ?: System.getenv(name))
        ?.trim()
        ?.takeIf { it.isNotEmpty() }

val requireReleaseSigningRaw = readSetting("REQUIRE_RELEASE_SIGNING") ?: "true"
val requireReleaseSigning = when (requireReleaseSigningRaw.lowercase()) {
    "true" -> true
    "false" -> false
    else -> throw GradleException(
        "REQUIRE_RELEASE_SIGNING invalido ('$requireReleaseSigningRaw'): use 'true' o 'false'."
    )
}

val keystorePath = readSetting("ANDROID_KEYSTORE_PATH")
val keystorePassword = readSetting("ANDROID_KEYSTORE_PASSWORD")
val keyAliasValue = readSetting("ANDROID_KEY_ALIAS")
val keyPasswordValue = readSetting("ANDROID_KEY_PASSWORD")

val signingValues = listOf(keystorePath, keystorePassword, keyAliasValue, keyPasswordValue)
val hasAnySigningInput = signingValues.any { it != null }
val hasAllSigningInputs = signingValues.all { it != null }

val isReleaseTaskRequested = gradle.startParameter.taskNames.any { task ->
    task.contains("Release", ignoreCase = true)
}

if (isReleaseTaskRequested && (requireReleaseSigning || hasAnySigningInput)) {
    if (!hasAllSigningInputs) {
        throw GradleException(
            "Firma Release requerida (fail-closed): defina ANDROID_KEYSTORE_PATH, " +
                "ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS y ANDROID_KEY_PASSWORD, " +
                "o use -PREQUIRE_RELEASE_SIGNING=false exclusivamente para validacion AOT estructural."
        )
    }
    val resolvedKeystore = File(keystorePath!!)
    if (!resolvedKeystore.isFile || resolvedKeystore.length() == 0L) {
        throw GradleException(
            "Firma Release requerida (fail-closed): el archivo ANDROID_KEYSTORE_PATH no existe o esta vacio."
        )
    }
    try {
        val ks = KeyStore.getInstance(resolvedKeystore, keystorePassword!!.toCharArray())
        if (!ks.containsAlias(keyAliasValue)) {
            throw GradleException(
                "Firma Release requerida (fail-closed): el alias configurado no existe en el keystore."
            )
        }
    } catch (e: GradleException) {
        throw e
    } catch (_: Exception) {
        throw GradleException(
            "Firma Release requerida (fail-closed): el keystore es invalido o las credenciales no corresponden."
        )
    }
}

android {
    namespace = "org.trazabilidad.trazabilidad_android_b"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "org.trazabilidad.trazabilidad_android_b"
        // SessionVault requiere API >= 23 para AndroidKeyStore + KeyGenParameterSpec AES-256-GCM.
        minSdk = maxOf(flutter.minSdkVersion, 23)
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (hasAllSigningInputs) {
            create("release") {
                storeFile = File(keystorePath!!)
                storePassword = keystorePassword
                keyAlias = keyAliasValue
                keyPassword = keyPasswordValue
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            // Nunca caer a la firma debug en Release.
            if (hasAllSigningInputs) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
