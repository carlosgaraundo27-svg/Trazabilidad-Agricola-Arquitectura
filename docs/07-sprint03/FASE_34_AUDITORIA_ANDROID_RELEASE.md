# FASE 34.1 — Auditoría Técnica de Android Release y Propuesta de Firma Fail-Closed

- **Proyecto:** TRAZA — Trazabilidad Agrícola (`carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`)
- **Fecha:** 2026-12-08
- **Baseline oficial verificado (`github/main`):** `6954e9dad5f8e0d19bb9099beff4bcd1bdfc13da` (integración PR #20, `v0.2.0`)
- **Worktree y rama creados:** `wt-sprint03-fase34-android-release` · `feat/sprint03-fase34-android-release` (`HEAD = 6954e9d`)
- **Alcance de Fase 34.1:** Exclusivamente auditoría técnica y diseño de propuesta. **Cero modificaciones de código fuente, cero secretos/keystores, cero commits, cero push y cero cambios sobre `repo-inventario` o contenedores permanentes.**

---

## 1. Versión de Gradle, AGP, Kotlin, Flutter y SDKs Android

Inspección directa en modo solo lectura sobre `clients/android_b/`:

| Componente | Valor verificado | Archivo fuente |
|---|---|---|
| Gradle Wrapper | **`9.5.0`** (`gradle-9.5.0-all.zip`, SHA-256 fijado: `a3c4ba4aca8f0075688b9c5b18939fd28e8cb4357c227da5c1d9f38343791439`) | `clients/android_b/android/gradle/wrapper/gradle-wrapper.properties` |
| Android Gradle Plugin (AGP) | **`9.3.1`** (`id("com.android.application") version "9.3.1"`) | `clients/android_b/android/settings.gradle.kts` |
| Kotlin Gradle Plugin | **`2.4.20`** (`id("org.jetbrains.kotlin.android") version "2.4.20"`) | `clients/android_b/android/settings.gradle.kts` |
| DSL de Gradle | **Kotlin DSL (`.kts`)** (`android.useAndroidX=true`, `android.newDsl=false`, `android.builtInKotlin=false`) | `clients/android_b/android/gradle.properties`, `*.gradle.kts` |
| JVM / Java Target | **Java 17** (`JavaVersion.VERSION_17`, `JvmTarget.JVM_17`) | `clients/android_b/android/app/build.gradle.kts` |
| Flutter / Dart SDK | Dart `^3.14.0`, versión app **`0.2.0+2`** (`versionName = 0.2.0`, `versionCode = 2`), revisión `.metadata`: `ab2912035e160d9cad6306df307576da6128ebdb` (canal `stable`) | `clients/android_b/pubspec.yaml`, `.metadata` |
| `applicationId` / `namespace` | `org.trazabilidad.trazabilidad_android_b` | `clients/android_b/android/app/build.gradle.kts` |
| `compileSdk` | `flutter.compileSdkVersion` (dinámico vía Flutter Gradle Plugin) | `clients/android_b/android/app/build.gradle.kts` |
| `ndkVersion` | `flutter.ndkVersion` | `clients/android_b/android/app/build.gradle.kts` |
| `minSdk` | `flutter.minSdkVersion` *(hallazgo: `SessionVault.kt` requiere API >= 23 para `KeyGenParameterSpec` + `AndroidKeyStore` AES-GCM; se recomienda garantizar explícitamente `maxOf(flutter.minSdkVersion, 23)`)* | `clients/android_b/android/app/build.gradle.kts`, `SessionVault.kt` |
| `targetSdk` | `flutter.targetSdkVersion` (dinámico vía Flutter Gradle Plugin) | `clients/android_b/android/app/build.gradle.kts` |
| Dependencias runtime | `flutter`, `material_ui: 1.1.0`, `sqflite: 2.4.6` (lockfile fijado en `pubspec.lock`) | `clients/android_b/pubspec.yaml` |

---

## 2. Estado de ProGuard / R8 y reglas mínimas requeridas

### Estado comprobado
- En `clients/android_b/android/app/build.gradle.kts` (`buildTypes.release`):
  - `isMinifyEnabled = true` (R8 activo).
  - `isShrinkResources = true` (eliminación de recursos no referenciados activa).
  - `proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))`.
- **Hallazgo crítico:** **`clients/android_b/android/app/proguard-rules.pro` NO existe** (`Test-Path == False`) ni está incluido en `proguardFiles(...)`.

### Reglas mínimas requeridas para `clients/android_b/android/app/proguard-rules.pro` (Fase 34.2)
1. **Actividad principal y puente nativo `MethodChannel("org.trazabilidad/session-vault")`:**
   - Preservar `org.trazabilidad.trazabilidad_android_b.MainActivity` y `org.trazabilidad.trazabilidad_android_b.SessionVault` (incluidos constructores y métodos invocados por reflexión o desde el embedding Flutter).
2. **Embedding Flutter y anotaciones `@Keep`:**
   - Conservar clases del embedding Flutter (`io.flutter.app.**`, `io.flutter.plugin.**`, `io.flutter.util.**`, `io.flutter.view.**`, `io.flutter.embedding.**`, `io.flutter.plugins.**`) y miembros anotados con `@androidx.annotation.Keep`.
3. **Plugin nativo `sqflite` (`2.4.6`):**
   - Preservar `com.tekartik.sqflite.**` para evitar eliminación accidental de clases JNI/MethodChannel bajo `proguard-android-optimize.txt`.
4. **Conservación de diagnósticos desofuscables sin exponer código fuente:**
   - `-keepattributes SourceFile,LineNumberTable` (junto con retención privada de `build/app/outputs/mapping/release/mapping.txt` para `retrace`, nunca distribuido dentro del APK/AAB).

---

## 3. Auditoría de seguridad de red, manifiestos y almacenamiento local

### 3.1 Manifiestos Android (Main / Release vs Debug)
- **`src/main/AndroidManifest.xml` (heredado íntegro por Release; no existe `src/release/AndroidManifest.xml`):**
  - `android:usesCleartextTraffic="false"` (**cero** `usesCleartextTraffic="true"`).
  - `android:allowBackup="false"` y `android:fullBackupContent="false"`.
  - `android:dataExtractionRules="@xml/data_extraction_rules"` (excluye `root`, `database`, `sharedpref`, `file` y `external` tanto de `cloud-backup` como de `device-transfer`).
  - Sin referencia a `network_security_config_debug`.
  - Permiso mínimo único: `android.permission.INTERNET`.
- **`src/debug/AndroidManifest.xml` y `src/debug/res/xml/network_security_config_debug.xml`:**
  - Mantienen `allowBackup="false"` y `usesCleartextTraffic="false"`, habilitando tráfico claro únicamente para `10.0.2.2`, `127.0.0.1` y `localhost` **aislado exclusivamente a la variante `debug`**.

### 3.2 Estrategia de inyección de `API_ORIGIN` (HTTPS fail-closed)
Verificado en `lib/main.dart`, `lib/transport.dart` y `test/api_origin_test.dart`:
- Inyección en tiempo de compilación vía `--dart-define=API_ORIGIN=https://<dominio>`.
- En `kReleaseMode == true`:
  - Sin `API_ORIGIN` (o vacío): lanza `StateError` sin fallback a `localhost`; `SessionApp` falla cerrado mostrando *"Falta un origen HTTPS valido para esta instalacion."* y oculta el formulario de login.
  - Rechaza cualquier `http://` y rechaza `localhost`, `*.localhost`, `127.0.0.0/8`, `10.0.2.2`, `0.0.0.0`, `[::1]` y `*.local` incluso sobre `https://`.
  - Prohíbe `DEBUG_CA_BASE64` en Release.
  - Exige cookies de sesión `Secure`, `HttpOnly`, `SameSite=Strict`, `path=/api/v1`, sin `Domain` y `maxAge <= 28800`; desactiva `followRedirects` y sanitiza mensajes de error.

### 3.3 Almacenamiento local offline (Keystore + SQLite)
- **Credenciales de sesión y perfil offline (`SessionVault.kt` + `KeystoreVault`):**
  - Almacenados **fuera de SQLite** en `context.noBackupFilesDir/session-v1.bin` mediante `AtomicFile` + `fd.sync()`.
  - Cifrados con **AES-256-GCM** usando clave generada en **`AndroidKeyStore`** (`alias = org.trazabilidad.session.v1`, IV aleatorio de 12 bytes, AAD = alias, limpieza en memoria `plaintext.fill(0)`, cero logs de diagnóstico criptográfico y tombstone duradero al cerrar sesión).
- **SQLite offline (`lib/storage.dart`, `sqflite: 2.4.6`):**
  - Base aislada por propietario (`b_${owner.key}.sqlite` en `getDatabasesPath()`, sandbox privado de la app, excluida de backups/transferencias por `allowBackup="false"` y `data_extraction_rules.xml`).
  - `PRAGMA foreign_keys = ON`, `journal_mode = WAL`, `synchronous = FULL`, verificación de `workspace` por propietario y triggers de inmutabilidad en capturas confirmadas y recibos.
  - **Hallazgo documentado (estado real):** SQLite **no guarda credenciales ni contraseñas**, pero tampoco emplea cifrado adicional de base de datos (p. ej. SQLCipher); la confidencialidad en reposo de los registros agrícolas offline descansa en el cifrado de almacenamiento del sistema operativo Android (FBE), el aislamiento del sandbox y la exclusión total de backups. Cualquier adopción de SQLCipher quedaría sujeta a decisión de amenaza frente a dispositivos rooteados (fuera de alcance de Fase 34.1).
- **Protección Git de secretos Android:** `clients/android_b/android/.gitignore` ya excluye `key.properties`, `**/*.keystore`, `**/*.jks` y `/local.properties`.

---

## 4. Esquema propuesto de firma fail-closed en Gradle y GitHub Actions

### Estado actual
`clients/android_b/android/app/build.gradle.kts` no declara `signingConfigs.release` (correctamente evita firmar Release con la clave `debug`), por lo que compilar en Release hoy produce artefactos **no firmados** sin distinguir entre validación estructural de PR y liberación firmada de producción.

### Propuesta de configuración fail-closed en `app/build.gradle.kts` (Fase 34.2)
1. **Variables de entorno / propiedades requeridas para firma Release (inyectadas exclusivamente desde secretos de GitHub Actions / entorno protegido del propietario; nunca en Git):**
   - `ANDROID_KEYSTORE_BASE64` *(solo en CI: decodificada en `$RUNNER_TEMP/release-keystore.jks` con `chmod 600` y eliminada en `if: always()`)*
   - `ANDROID_KEYSTORE_PATH` *(ruta temporal en CI o ruta local protegida fuera del repo)*
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
2. **Regla estricta fail-closed en Gradle:**
   - Leer el indicador explícito `-PREQUIRE_RELEASE_SIGNING=true|false` (por defecto **`true`** cuando se invoca cualquier tarea `assembleRelease` / `bundleRelease` sin bandera explícita, o si se suministra parcialmente alguna variable de firma).
   - Si `REQUIRE_RELEASE_SIGNING == true` (o si al menos una de las 4 variables de firma está presente pero falta alguna otra, o el archivo keystore no existe / pesa 0 bytes): **lanzar `GradleException` inmediatamente**, impidiendo generar un AAB/APK aparentemente publicable o caer a la clave `debug`.
   - Si `REQUIRE_RELEASE_SIGNING == false` **y** las 4 variables de firma están completamente ausentes: permitir únicamente compilación de **validación estructural AOT en CI de PR** (artefacto marcado como no firmado y **nunca** publicado como release distribuible).

### Propuesta concreta para CI (`.github/workflows/ci.yml` y pipeline de Release)
- **Estado actual en `.github/workflows/ci.yml`:** el job `flutter` (1 de los 7 jobs) ejecuta `flutter pub get --enforce-lockfile`, `flutter analyze lib test`, `flutter test --coverage` y sube `coverage/dart/` para SonarCloud. **No compila AOT Release ni inspecciona el manifiesto empaquetado.**
- **Revisión del borrador histórico (`repo-inventario/.github/workflows/android-release-validation.yml`):**
  - Aporte reutilizable: Java 17 (Temurin), compilación AOT con dominio sintético RFC 2606 (`https://traza.example.test`) e inspección fail-closed del `AndroidManifest.xml` empaquetado vía `aapt2`/`apkanalyzer`.
  - Defectos que **deben corregirse** antes de integrar en Fase 34.2:
    1. Línea 50 usa `flutter pub get` **sin `--enforce-lockfile`** (fallaría SonarCloud `githubactions:S8550`).
    2. No incluye `--obfuscate --split-debug-info=build/symbols`, `proguard-rules.pro`, ni verificación de `mapping.txt`.
    3. No valida la firma fail-closed ni construye AAB (`flutter build appbundle`).
- **Propuesta de integración CI recomendada (Fase 34.2):**
  1. **En `.github/workflows/ci.yml` (manteniendo los 7 jobs actuales):** ampliar el job `flutter` (con `setup-java` Temurin 17 y `timeout-minutes: 25`) o añadir un paso condicionado dentro del mismo job `flutter` que ejecute:
     - `flutter pub get --enforce-lockfile`
     - `flutter analyze lib test`
     - `flutter test --coverage` + normalización LCOV para SonarCloud (sin regresiones)
     - Prueba negativa Gradle fail-closed (comprobar que `bundleRelease`/`assembleRelease` **falla** sin credenciales cuando no se pasa `-PREQUIRE_RELEASE_SIGNING=false`)
     - Compilación AOT estructural con `-PREQUIRE_RELEASE_SIGNING=false`:
       `flutter build apk --release --obfuscate --split-debug-info=build/symbols --dart-define=API_ORIGIN=https://traza.example.test`
       y verificación de generación de `mapping.txt` + símbolos Dart + inspección fail-closed de `AndroidManifest.xml` empaquetado (`aapt2`/`apkanalyzer`: `usesCleartextTraffic=false`, `debuggable=false`, `allowBackup=false`, sin `networkSecurityConfig`).
     - **Sin subir ni publicar APKs no firmados como releases.**
  2. **Workflow dedicado de liberación firmada (`.github/workflows/android-release.yml`, activación manual `workflow_dispatch` sobre entorno protegido `android-release`, Fase 34.2/35):**
     - Requiere secretos del propietario (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) y `API_ORIGIN` HTTPS real (validado fail-closed antes de compilar).
     - Ejecuta con `REQUIRE_RELEASE_SIGNING=true` generando **AAB firmado** (`flutter build appbundle --release --obfuscate --split-debug-info=build/symbols`) y **APK firmado por ABI** (`flutter build apk --release --split-per-abi --obfuscate --split-debug-info=build/symbols`), verifica firma con `apksigner verify` / `jarsigner -verify`, calcula SHA-256, limpia el keystore temporal en `if: always()` y archiva de forma separada los artefactos distribuibles y el paquete privado de símbolos (`build/symbols/` + `mapping.txt`).

---

## 5. Estrategia de ofuscación y retención de símbolos

- **Compilación AOT ofuscada:**
  - Dart: `--release --obfuscate --split-debug-info=build/symbols` (genera `app.android-arm.symbols`, `app.android-arm64.symbols`, `app.android-x64.symbols`).
  - Android/Kotlin/Java (R8): `isMinifyEnabled = true`, `isShrinkResources = true`, `proguard-rules.pro` (genera `build/app/outputs/mapping/release/mapping.txt`).
- **Aislamiento y retención:**
  - `clients/android_b/.gitignore` ya ignora `/build/`, `app.*.symbols` y `app.*.map.json` (nunca se versionan en Git ni se incluyen dentro del APK/AAB).
  - En releases reales, archivar `build/symbols/` + `mapping.txt` como artefacto privado indexado por versión (`v0.2.0+2`), con retención controlada (p. ej. 90 días en GitHub Artifacts y copia en bóveda privada del propietario), para permitir desofuscar trazas de fallo mediante `flutter symbolize` y `retrace`.

---

## 6. Comportamiento en Windows (WDAC) vs ejecución en CI (`ubuntu-latest`)

- **Host Windows actual:** Windows Defender Application Control (WDAC) bloquea la ejecución local de `flutter_tester.exe` (confirmado en fases previas), y existe restricción explícita de no intervenir el SDK Android local ni alterar el entorno del host.
- **GitHub Actions (`ubuntu-latest`):** dispone de Android SDK (`cmdline-tools`, `build-tools` con `aapt2`/`apkanalyzer`/`apksigner`), Java 17 (Temurin) y Flutter `stable` sin bloqueo WDAC. En consecuencia, **toda** ejecución de `flutter test --coverage`, pruebas Gradle fail-closed, compilación AOT Release (`apk`/`appbundle`) e inspección de manifiesto empaquetado debe ejecutarse y verificarse exclusivamente en `ubuntu-latest`.

---

## 7. Estado de protecciones al cierre de Fase 34.1

- **`wt-sprint03-fase34-android-release`:** rama `feat/sprint03-fase34-android-release`, `HEAD = 6954e9dad5f8e0d19bb9099beff4bcd1bdfc13da`, `STAGED = 0`, **cero archivos de código fuente modificados**, único archivo nuevo: este informe `docs/07-sprint03/FASE_34_AUDITORIA_ANDROID_RELEASE.md`.
- **`repo-inventario`:** intacto en `chore/preparacion-sprint02` (`402ae50533b8d40f31a10221f9af29ba2ece07f6`, `STAGED = 0`, remoto `origin -> all-refs.bundle` intacto, `github/main` en `6954e9d`).
- **Worktrees históricos:** todos conservados intactos.
- **Contenedores permanentes Docker:** `repo-inventario-app-1`, `repo-inventario-db-1` y `repo-inventario-redis-1` activos y saludables (`healthy`), sin reinicios ni alteraciones.
- **Secretos / keystores:** cero claves privadas, keystores ni `key.properties` generados o versionados.
