# Expediente Final de Cierre y Sustentación — Sprint 3 (TRAZA — Trazabilidad Agrícola)

- **Proyecto:** TRAZA — Trazabilidad Agrícola (`carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`)
- **Fecha de congelamiento documental:** 2026-12-08
- **Rama oficial congelada (`github/main`):** **`5dc58a336310e2df66fa4d3273a780de3eb07627`**
- **Versión del producto:** `v0.2.0` (`package.json: 0.2.0`, `clients/android_b/pubspec.yaml: 0.2.0+2`, `sonar-project.properties: 0.2.0`, contrato OpenAPI `0.4.0`, tag anotado `v0.2.0` en `93016b50a112d397c2c1e47cef6a31c181cc18b7`)
- **Propósito:** Consolidar la trazabilidad técnica, evidencias de CI/CD, métricas de SonarCloud, reportes de auditoría y frontera de dependencias externas del Sprint 3 para sustentación académica y revisión técnica.

---

## 1. Resumen ejecutivo

Durante el Sprint 3 se ejecutaron e integraron en `main`, mediante merge commits estándar (`--merge`) y validación completa de 7 jobs en GitHub Actions + Quality Gate de SonarCloud, cuatro bloques técnicos sucesivos sobre la línea base `v0.2.0`:

1. **Alineación de versionado `v0.2.0` (PR #18):** cierre formal del ciclo previo y apertura de la referencia `previous_version = 0.1.0` en SonarCloud.
2. **Endurecimiento HTTP, `Dockerfile HEALTHCHECK`, `compose.prod.yaml` y Nginx (PR #19 — Fases 32 / 32.1 / 32.2):** `TRUST_PROXY_HOPS` validado (`0..2`), caché `immutable` exclusivamente en `/assets/*` versionados por Vite vs `no-store` en HTML/API/QR/health, HSTS de defensa en profundidad deduplicado por Nginx, secretos por archivos montados `:ro`, red interna `data_net (internal: true)`, actualización de Nginx a la rama estable soportada `nginx:1.30.8-alpine` y validación automatizada `compose.prod.yaml` + `nginx -t` en CI.
3. **Política de migraciones *Expand-and-Contract* y Backup/Restore cifrado de PostgreSQL 18 (PR #20 — Fases 33 / 33.1 / 33.2):** validador SQL sin `child_process`/`git` (`S4036`) ni `await` en bucles (`S9382`) integrado en CI, inmutabilidad de `migrations/001`–`008`, `backup-prod.sh` con cifrado asimétrico `age` + SHA-256 + manifiesto JSON + `rclone` obligatorio en modo productivo, `restore-verify.sh` fail-closed en contenedor `--network none` con readiness TCP PG 18, plantillas `systemd` deshabilitadas y prueba real end-to-end `test-backup-restore.sh` (positivo + 6 casos negativos) ejecutada tanto localmente como en GitHub Actions.
4. **Compilación Android Release AOT, R8 y firma fail-closed en CI (PR #21 — Fases 34.1 / 34.2 / 34.3):** `minSdk = maxOf(flutter.minSdkVersion, 23)`, `proguard-rules.pro` mínimo para Flutter/sqflite/`SessionVault`, política fail-closed en `build.gradle.kts` (rechaza `assembleRelease`/`bundleRelease` sin keystore con `GradleException`), ampliación del job `flutter` en `ci.yml` (compilación AOT ofuscada + prueba negativa fail-closed + inspección `aapt2` de `AndroidManifest.xml` empaquetado) y workflow manual dedicado `android-release.yml` para AAB/APK firmados y archivo privado de símbolos.

---

## 2. Cadena de integración oficial en `main`

| Orden | Fase | Pull Request | Merge Commit en `main` | Workflow CI Post-Merge (`main`) | Resultado CI (7 jobs) | SonarCloud `main` |
|---|---|---|---|---|---|---|
| 0 | Cierre `v0.2.0` (baseline Sprint 3) | PR #18 | `93016b50a112d397c2c1e47cef6a31c181cc18b7` (`v0.2.0`) | `47969421718` | `7 / 7 success` | `OK (PASSED)` |
| 1 | Fase 32 — Endurecimiento HTTP, Compose y Nginx `1.30.8-alpine` | PR #19 | `ffeeb333b2d09e61f20e727ab6850d9642552974` | `48104195343` | `7 / 7 success` | `OK (PASSED)` |
| 2 | Fase 33 — Migraciones Expand-and-Contract y Backup/Restore PG 18 | PR #20 | `6954e9dad5f8e0d19bb9099beff4bcd1bdfc13da` | `48120398104` | `7 / 7 success` | `OK (PASSED)` |
| 3 | Fase 34 — Android Release AOT, R8 y firma fail-closed | PR #21 | **`5dc58a336310e2df66fa4d3273a780de3eb07627`** | **`48132572139`** | **`7 / 7 success`** | **`OK (PASSED)`** |

---

## 3. Evidencia consolidada de calidad y seguridad en `main` (`5dc58a3`)

### 3.1 GitHub Actions (`.github/workflows/ci.yml` — Run `48132572139`)

Los 7 jobs concluyeron en **`completed / success`** sobre `5dc58a336310e2df66fa4d3273a780de3eb07627`:
- **`verify`:** `npm audit`, `format:check`, `check`, validador Expand-and-Contract (`16` migraciones históricas inmutables verificadas), `90 / 90 node:test`, comparador de snapshots Python, prueba real E2E `scripts/test-backup-restore.sh` con `age 1.2.1` nativo y PostgreSQL 18 efímero (`3:375.500:SYN-LOT-001,SYN-LOT-002,SYN-LOT-003` + 6 escenarios negativos), `test:redis`, `test:integration`, `vite build` y Playwright E2E.
- **`jest`:** `14 / 14` suites Jest (`135 / 135` pruebas aprobadas, `0` fallos, incluyendo las 17 pruebas CI-gated de `tests/jest/http-security.test.js`) y cobertura `c8` sobre `server/` y `scripts/`.
- **`compose`:** validación de `compose.prod.yaml` (estándar + perfil `ops`), `nginx -t` endurecido con `nginx:1.30.8-alpine` (`--user 101:101 --cap-drop ALL --read-only --security-opt no-new-privileges:true`) y verificación E2E de `compose.yaml` + `compose.test.yaml` con reinicio.
- **`flutter`:** Java 17 (Temurin), `flutter pub get --enforce-lockfile`, `flutter analyze lib test`, `flutter test --coverage`, normalización LCOV, compilación AOT Release ofuscada (`app-release.apk` `46.7 MB`, `mapping.txt`, 3 archivos `.symbols`), prueba negativa fail-closed (`assembleRelease` bloqueado con `GradleException` sin credenciales) e inspección `aapt2` (`usesCleartextTraffic='false'`, `debuggable=None`, `allowBackup='false'`, `networkSecurityConfig=None`).
- **`python`:** `unittest` de respaldo y reporte Cobertura XML.
- **`laboratory / laboratory`:** mediciones aisladas y cobertura real.
- **`sonar`:** descarga y verificación SHA de reportes LCOV/XML y evaluación bloqueante del Quality Gate.

### 3.2 SonarCloud en `main` (Análisis `c5e38028-f9cc-4e4f-9429-49b93920c154`)

| Métrica | Valor verificado en `main` (`5dc58a3`) | Umbral / Estado |
|---|---|---|
| **Quality Gate** | **`OK` (`PASSED`)** | Aprobado |
| **New Security Rating** | **`A` (`1.0`)** (`0` vulnerabilidades totales y nuevas) | Aprobado |
| **New Reliability Rating** | **`A` (`1.0`)** | Aprobado |
| **New Maintainability Rating** | **`A` (`1.0`)** | Aprobado |
| **New Coverage (`previous_version = 0.1.0`)** | **`94.8 %`** | `>= 80 %` (Aprobado) |
| **Cobertura global del repositorio** | **`77.4 %`** (subió desde `76.6 %` en `v0.2.0`) | Mejora verificada |
| **New Duplicated Lines Density** | **`0.0 %`** | `<= 3 %` (Aprobado) |
| **New Security Hotspots Reviewed** | **`100.0 %`** (`0` hotspots nuevos) | `100 %` (Aprobado) |

---

## 4. Índice de reportes técnicos y evidencias consolidadas

Todos los reportes técnicos del Sprint 3 están consolidados en `docs/07-sprint03/`:

1. [FASE_21_DIAGNOSTICO_SONARCLOUD_MAIN.md](FASE_21_DIAGNOSTICO_SONARCLOUD_MAIN.md) — Diagnóstico de cobertura histórica y Quality Gate en `main`.
2. [FASE_22_IMPLEMENTACION_COBERTURA.md](FASE_22_IMPLEMENTACION_COBERTURA.md) — Implementación de cobertura multi-lenguaje y normalización LCOV.
3. [FASE_32_HARDENING_HTTP_Y_COMPOSE_PRODUCCION.md](FASE_32_HARDENING_HTTP_Y_COMPOSE_PRODUCCION.md) — Endurecimiento HTTP, `TRUST_PROXY_HOPS`, `Cache-Control`, `HEALTHCHECK`, `compose.prod.yaml` y Nginx `1.30.8-alpine`.
4. [POLITICA_MIGRACIONES_EXPAND_CONTRACT.md](POLITICA_MIGRACIONES_EXPAND_CONTRACT.md) — Política formal Expand-and-Contract e inmutabilidad de migraciones SQL.
5. [FASE_33_MIGRACIONES_BACKUP_RESTORE.md](FASE_33_MIGRACIONES_BACKUP_RESTORE.md) — Auditoría de `migrations/001`–`008`, validador SQL, backup cifrado `age`, restauración verificada y plantillas `systemd`.
6. [FASE_33_1_REVISION_INTEGRACION_CI.md](FASE_33_1_REVISION_INTEGRACION_CI.md) — Revisión de seguridad de scripts, evidencia E2E en GitHub Actions y resultados de CI/SonarCloud del PR #20.
7. [FASE_34_AUDITORIA_ANDROID_RELEASE.md](FASE_34_AUDITORIA_ANDROID_RELEASE.md) — Auditoría técnica de Gradle `9.5.0` / AGP `9.3.1` / R8 / `SessionVault` y diseño de firma fail-closed en CI.

---

## 5. Separación honesta de alcance: validado vs pendiente de infraestructura externa

| Dimensión | Estado real | Detalle |
|---|---|---|
| Hardening HTTP, `TRUST_PROXY_HOPS`, `Cache-Control`, `HEALTHCHECK`, `compose.prod.yaml`, Nginx pre-TLS (`1.30.8-alpine`) | **Implementado e integrado en `main` · Validado en CI** | No desplegado en servidor público; TLS productivo (`deploy/nginx-tls.conf.template`) requiere dominio y certificados reales. |
| Política Expand-and-Contract + Backup/Restore cifrado `age` + E2E real | **Implementado e integrado en `main` · Validado en CI** | Modo productivo (`backup-prod.sh --mode prod`) requiere proveedor `rclone` externo y clave privada `age` custodiada fuera del VPS; retención GFS (`7d/4s/12m`) y **RPO 24 h / RTO 4 h** continúan como propuestas provisionales no aprobadas; `systemd` permanece deshabilitado. |
| Android Release AOT, R8, `proguard-rules.pro` y firma fail-closed | **Implementado e integrado en `main` · Validado en CI** | Validación estructural AOT + prueba negativa fail-closed + `aapt2` pasan en `ubuntu-latest`; la emisión de AAB/APK firmados distribuibles vía `android-release.yml` requiere keystore real del propietario y dominio HTTPS definitivo. |
| Despliegue productivo, DNS/CAA/TLS/CDN, CD y prueba sostenida EQ-01 (`100 VU / 10 min`) | **Pendiente de infraestructura externa (Fases 35–36)** | Sujeto a aprovisionamiento de servidor Linux, dominio estable (`PUBLIC_BASE_URL` inmutable antes de imprimir QR) y secretos productivos. |
| Deuda técnica conocida documentada | **Documentada y controlada** | `style-src 'unsafe-inline'` en CSP por estilos en línea en `web/main.jsx`; límite de 1 réplica de `app` mientras `express-rate-limit` opere en memoria; `X-01` (ETL/Datamart) y `X-02` (aceptación de campo/docente) separados del alcance técnico automático. |

---

## 6. Integridad del entorno local y protecciones

Verificado al congelamiento documental de Fase 34.4:
- **`github/main` y rama local `main`:** `5dc58a336310e2df66fa4d3273a780de3eb07627` (cero código fuente modificado en esta fase).
- **`repo-inventario`:** intacto en `chore/preparacion-sprint02` (`402ae50533b8d40f31a10221f9af29ba2ece07f6`, `STAGED = 0`), remoto `origin` preservado en `all-refs.bundle`, `.env` original nunca leído ni copiado.
- **Contenedores permanentes Docker:** `repo-inventario-app-1`, `repo-inventario-db-1` y `repo-inventario-redis-1` activos y saludables (`healthy`).
- **Secretos:** cero contraseñas, tokens, claves privadas `age` ni keystores Android versionados en Git.
