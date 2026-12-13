# ENTREGA FINAL — Sprint 3 (TRAZA — Trazabilidad Agrícola)

- **Proyecto:** TRAZA — Trazabilidad y Gestión Comercial de Palta Hass
- **Repositorio oficial:** `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`
- **Versión del producto:** `0.2.0` (Node.js / `sonar.projectVersion`) · `0.2.0+2` (Flutter) · OpenAPI `0.4.0`
- **Tag oficial anotado:** `v0.2.0` (`93016b50a112d397c2c1e47cef6a31c181cc18b7`)
- **Último SHA integrado en `main`:** `ba08111442a3d473e7cede2aa48cc0a47aa74329` (merge PR #26)
- **Trazabilidad exacta de Fase 36 (EQ-01):**
  - Código EQ-01 medido: `6d6fcd426672d9ea174aa97e51b3359e388086e3` (CI `49120173203`, **7/7 `success`**)
  - HEAD final del PR #26: `7a9336868e10a52686d231147b16d2d1b8a2cb9a` (CI `49124227429`, **7/7 `success`**, SonarCloud PR #26 `OK` `88,8 %`)
  - Merge commit en `main`: `ba08111442a3d473e7cede2aa48cc0a47aa74329` (CI post-merge `49127204327`, intento #2 **7/7 `success`**, SonarCloud `main` `OK` `88,7 %`)
- **Guía práctica de defensa:** [GUIA_DEFENSA_FINAL_SPRINT03.md](GUIA_DEFENSA_FINAL_SPRINT03.md)
- **Fecha de corte documental:** `2026-12-13`

---

## 1. Matriz de cierre del Sprint 3

| Componente | Estado real | Evidencia |
| --- | --- | --- |
| **GEO-01** (Mapa interactivo de parcelas y compatibilidad Nginx) | **Integrado** | PR #23 (`91df95b`, [GEO_01_MAPA_INTERACTIVO_PARCELAS.md](GEO_01_MAPA_INTERACTIVO_PARCELAS.md)) y PR #25 (`218503d`, `Permissions-Policy: geolocation=(self)`). |
| **Fase 32** (Endurecimiento HTTP, `TRUST_PROXY_HOPS`, `compose.prod.yaml`, Nginx `1.30.8-alpine`) | **Integrada** | PR #19 (`ffeeb33`, [FASE_32_HARDENING_HTTP_Y_COMPOSE_PRODUCCION.md](FASE_32_HARDENING_HTTP_Y_COMPOSE_PRODUCCION.md), [compose.prod.yaml](../../compose.prod.yaml)). |
| **Fase 33** (Migraciones Expand-and-Contract y backup/restore cifrado PostgreSQL 18) | **Integrada** | PR #20 (`6954e9d`, [FASE_33_MIGRACIONES_BACKUP_RESTORE.md](FASE_33_MIGRACIONES_BACKUP_RESTORE.md), [POLITICA_MIGRACIONES_EXPAND_CONTRACT.md](POLITICA_MIGRACIONES_EXPAND_CONTRACT.md), E2E `age` en CI `verify`). |
| **Fase 34.2 / 34.2.1** (Android Release AOT, R8, firma fail-closed y cifrado `age` de símbolos) | **Integrada** | PR #21 (`5dc58a3`) y PR #24 (`881d4cd`, [FASE_34_AUDITORIA_ANDROID_RELEASE.md](FASE_34_AUDITORIA_ANDROID_RELEASE.md), [.github/workflows/android-release.yml](../../.github/workflows/android-release.yml), [scripts/android/verify_release_artifacts.py](../../scripts/android/verify_release_artifacts.py)). |
| **Fase 35.0** (Diagnóstico de infraestructura, DNS, VPS, TLS y CD) | **Diagnóstico completado** | Diagnóstico de solo lectura completado el `2026-12-12/13` (confirmó dominio `trazaagricola.com` sin registrar en Verisign WHOIS/RDAP, sin VPS contratado y sin almacenamiento offsite `rclone`). |
| **Fase 35.0.1** (Remediación Nginx `geolocation=(self)` y redirección canónica `www` sin open redirect) | **Integrada** | PR #25 (`218503d`, [deploy/nginx.conf](../../deploy/nginx.conf), [deploy/nginx-tls.conf.template](../../deploy/nginx-tls.conf.template), [scripts/render-nginx-tls.js](../../scripts/render-nginx-tls.js)). |
| **Fase 35 — despliegue público** (VPS, dominio, DNS, TLS real, backup offsite y CD) | **Bloqueado por infraestructura externa** | Fase 35.0: **NO** existe dominio registrado, **NO** existe VPS contratado, **NO** existen certificados TLS reales ni destino `rclone` configurado. |
| **Fase 36 — EQ-01** (Validación sostenida `100 VU / 10 min` QR público) | **Aprobado en laboratorio controlado** | [FASE_36_EQ01_VALIDACION_RENDIMIENTO_QR.md](FASE_36_EQ01_VALIDACION_RENDIMIENTO_QR.md) y [eq01-summary.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/eq01-summary.json) (CI `49120173203`: `12.341/12.341` HTTP 200 válidos, `p95 = 249,999 ms`, `0 %` 5xx, `0` 429, `100` IPs reales). |
| **PR #26** (Integración EQ-01 y cierre Sprint 3) | **Integrado** | Merge commit `ba08111442a3d473e7cede2aa48cc0a47aa74329`, CI post-merge `49127204327` (intento #2 `7/7 success`) y SonarCloud `main` `OK` (`88,7 %`). |

---

## 2. Trazabilidad de Pull Requests integrados en `main`

| PR | Enlace | Estado | Merge commit en `main` | Alcance integrado |
| --- | --- | --- | --- | --- |
| **PR #16** | `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/16` | `merged` | `c9885e5044d7b097bd29b84151474a47a5ad596e` | Cobertura real Dart/Python en SonarCloud y remediación de seguridad CI. |
| **PR #17** | `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/17` | `merged` | `c7dd162e44d620b5b104400f526a83aba0a41a4d` | Corrección determinista de readiness TCP PostgreSQL 18 en Jest. |
| **PR #18** | `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/18` | `merged` | `93016b50a112d397c2c1e47cef6a31c181cc18b7` | Inicio formal del ciclo versión `0.2.0` (tag anotado `v0.2.0`). |
| **PR #19** | `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/19` | `merged` | `ffeeb333b2d09e61f20e727ab6850d9642552974` | Fase 32: hardening HTTP Express, `compose.prod.yaml`, Nginx `1.30.8-alpine`. |
| **PR #20** | `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/20` | `merged` | `6954e9dad5f8e0d19bb9099beff4bcd1bdfc13da` | Fase 33: validador Expand-and-Contract y backups cifrados `age` + E2E restore. |
| **PR #21** | `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/21` | `merged` | `5dc58a336310e2df66fa4d3273a780de3eb07627` | Fase 34: compilación AOT Android Release, R8, `proguard-rules.pro` y firma fail-closed. |
| **PR #23** | `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/23` | `merged` | `91df95b026a885d7b880ade389f0ac21c1b50be0` | GEO-01: mapa interactivo Leaflet de parcelas y saneamiento de enlaces Sprint 2. |
| **PR #24** | `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/24` | `merged` | `881d4cd85a157f84398cf4d0b8e000fa7edf9875` | Fase 34.2/34.2.1: cifrado `age` de símbolos Android, `publish_signed_artifacts = false` y verificador APK/AAB. |
| **PR #25** | `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/25` | `merged` | `218503dd1412334820a50453b3b5777e475e5bb6` | Fase 35.0.1: `Permissions-Policy: geolocation=(self)` y redirección canónica `www` anti-open-redirect. |
| **PR #26** | `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/26` | `merged` | `ba08111442a3d473e7cede2aa48cc0a47aa74329` | Fase 36: validación sostenida EQ-01 (`100 VU / 10 min`), evidencias sanitizadas y documentación de cierre Sprint 3. |

*(PR #22 y PR #9 permanecen abiertos como documentación histórica sin afectar el código de `main`.)*

---

## 3. GitHub Actions y SonarCloud (distinción PR vs Post-Merge en `main`)

### 3.1 Ejecuciones de GitHub Actions (7 jobs conservados)

| Ejecución / Run ID | Contexto | SHA | Resultado verificado | Observaciones transparentes |
| --- | --- | --- | --- | --- |
| `49058093587` | Post-merge PR #24 (`push main`) | `881d4cd` | **7/7 `success`** | Todos los controles Android/`age` verificados en `main`. |
| `49060536320` | PR #25 sincronizado (`pull_request`) | `1a22828` | **7/7 `success`** | Coexistencia confirmada de `flutter` (PR #24) y `compose` Nginx TLS (PR #25). |
| `49117460168` | Post-merge PR #25 (`push main`) | `218503d` | `5/7 success`, `flutter` `failure`, `sonar` `skipped` | Incidencia externa de red en Gradle (`Gradle threw an error while downloading artifacts from the network`); se conserva documentada sin ocultarla. |
| `49120173203` | PR #26 código EQ-01 (`pull_request`) | `6d6fcd4` | **7/7 `success`** | Ejecutó EQ-01 `APROBADO` (`12.341/12.341`, `p95 = 249,999 ms`); `capacity/smoke` se detuvo por pico aislado (`2.926,8 ms`) sin afectar EQ-01 dedicado. |
| `49124227429` | PR #26 HEAD final (`pull_request`) | `7a93368` | **7/7 `success`** | Validó código + evidencias sanitizadas + informes (`laboratory`: `1.353 s`). |
| `49127204327` (Intento #1) | Post-merge PR #26 (`push main`) | `ba081114` | `5/7 success`, `flutter` `failure`, `sonar` `skipped` | `verify`, `compose`, `jest`, `python` y `laboratory` (`1.797 s` = `29m 57s`, completo con screening + EQ-01) aprobaron; `flutter` (`151121651208`) falló por `HTTP 429 Too Many Requests` externo desde Maven Central (`repo.maven.apache.org`). |
| `49127204327` (Intento #2) | Post-merge PR #26 (`rerun-failed-jobs`) | `ba081114` | **7/7 `success`** | Reintento acotado de `flutter` (`151133994804`, `313 s`, `success`) y `sonar` (`151135814873`, `success`) sin modificar código. |

### 3.2 Resultados verificados en SonarCloud (PR #26 vs `main`)

| Ámbito SonarCloud | Revisión analizada | Fecha análisis | Quality Gate | New Code Coverage | Cobertura global | Ratings (Sec/Rel/Mnt) | Bugs / Vulns / Hotspots / Dup |
| --- | --- | --- | --- | ---: | ---: | --- | --- |
| **PR #26 (`pullRequest=26`)** | `7a9336868e10a52686d231147b16d2d1b8a2cb9a` | `2026-12-13T15:16:34Z` | **`OK` (`PASSED`)** | **`88,8 %`** | `79,3 %` | **`A` / `A` / `A`** | `0` / `0` / `0` / `0,0 %` |
| **Rama `main` (`branch=main`, post-merge PR #26)** | `ba08111442a3d473e7cede2aa48cc0a47aa74329` | `2026-12-13T16:04:17Z` | **`OK` (`PASSED`)** | **`88,7 %`** (`3.019` líneas, `309` sin cubrir) | **`79,1 %`** | **`A` / `A` / `A`** | `0` / `0` / `0` / `0,0 %` |

*(No se afirma que la cobertura global supere el 80 %; el umbral del 80 % aplica a código nuevo y se supera ampliamente con `88,7 %` en `main`.)*

---

## 4. Matriz consolidada de pruebas

| Suite / Verificación | Alcance | Evidencia verificada |
| --- | --- | --- |
| `npm run check` | Sintaxis ESM, límites entre módulos de dominio, OpenAPI 3.1 y enlaces Markdown | **OK** (`exit 0`) |
| `npm test` (`node:test`) | Dominio, HTTP hardening, Nginx TLS, GEO-01, política Expand-and-Contract, EQ-01 | **101/101 PASS** |
| Jest (`tests/jest`) | Reglas de negocio, seguridad HTTP/RBAC, persistencia PostgreSQL 18, componentes React y mapas | **PASS** en `main @ ba081114` (`49127204327`) |
| Python (`tests/backup`) | Comparador de snapshots, restauración segura y verificador APK/AAB/símbolos `age` | **26/26 PASS** en `main @ ba081114` (`49127204327`) |
| Flutter / Android AOT | `flutter pub get --enforce-lockfile`, `flutter analyze`, `flutter test --coverage`, APK/AAB AOT ofuscados, `age` sintético y 3 pruebas fail-closed Gradle | **PASS** en `main @ ba081114` (`49127204327` intento #2) |
| E2E Playwright + Redis + Integración + Backup/Restore `age` | Flujos UI (incluido GEO-01), caché Redis, PostgreSQL 18 y ciclo backup→cifrado→restore efímero | **PASS** en `main @ ba081114` (`49127204327`) |
| Docker Compose + Nginx HTTP/TLS endurecido | `compose.prod.yaml config -q`, `nginx -t` (`101:101`, `cap_drop ALL`, `read_only`) y 9 sondas HTTP/HTTPS/ACME/421/SNI | **PASS** en `main @ ba081114` (`49127204327`) |
| Laboratorio rendimiento EQ-01 (`k6`) | `100 VU / 10 min`, `100` IPs reales, `12.341` HTTP 200 válidos, `p95 = 249,999 ms`, `0 %` 5xx | **APROBADO** (`49120173203` en `6d6fcd4`; re-ejecutado `success` en `49127204327`) |

---

## 5. Estado de Docker Compose

- **Entorno local demostrativo (`compose.yaml`, proyecto permanente `repo-inventario`):** operativo y verificado saludable (`repo-inventario-app-1` en `127.0.0.1:3000` con `GET /health → 200 {"status":"ok"}`, `repo-inventario-db-1` PostgreSQL 18 y `repo-inventario-redis-1` Redis 8 en estado `healthy`).
- **Entorno de preparación productiva ([compose.prod.yaml](../../compose.prod.yaml)):** validado sintácticamente (`docker compose config -q`) junto con [deploy/nginx.conf](../../deploy/nginx.conf) y [deploy/nginx-tls.conf.template](../../deploy/nginx-tls.conf.template) (vía `scripts/render-nginx-tls.js`), con aislamiento `data_net` (`internal: true`), secretos en `/run/secrets/*`, usuario no privilegiado y `read_only`. **No desplegado** en servidor externo por ausencia de VPS, dominio y certificados TLS reales.

---

## 6. Riesgos conocidos y limitaciones demostradas

1. **Sin despliegue público productivo:** no existe dominio registrado (`trazaagricola.com` devuelve `No match` en Verisign WHOIS y `NXDOMAIN` en DNS público), no existe VPS contratado, no hay certificados TLS públicos emitidos ni renovación ACME activa.
2. **Sin destino externo de backups configurado:** las herramientas de Fase 33 (`backup-prod.sh` y `restore-verify.sh`) están verificadas E2E en CI, pero falta contratar almacenamiento offsite (`rclone`), generar la identidad privada `age` del propietario fuera del servidor y definir retención GFS.
3. **Sin CD ni GitHub Environments configurados:** existen `0` entornos GitHub (`production` / `android-release`) y ningún workflow que publique `APP_IMAGE@sha256` en GHCR ni ejecute despliegue/rollback en servidor.
4. **Limitaciones del laboratorio EQ-01:** `100 VU / 10 min` se acreditó sobre runner virtualizado con tráfico loopback sintético (sin TLS/Nginx/NAT real ni mezcla de escrituras); además se registró un pico puntual `max = 2.775 ms` y un fallo puntual en `capacity/smoke` (`2.926,8 ms`) en run `49120173203`.
5. **Dependencia externa de Maven Central en runners públicos:** comprobada en runs `49117460168` y `49127204327` (intento #1) con `HTTP 429 Too Many Requests` al descargar plugins Gradle; mitigable en el futuro mediante caché Gradle (`gradle/actions/setup-gradle`).
6. **Otras limitaciones documentadas y conservadas con honestidad:**
   - Cobertura global SonarCloud `79,1 %` (`< 80 %`, aunque código nuevo alcanza `88,7 %` en `main` con Quality Gate `OK`).
   - `express-rate-limit` opera en memoria local del proceso Node.js (exige mantener `1` réplica de `app` hasta usar store compartido).
   - Deuda técnica CSP: `style-src 'self' 'unsafe-inline'` requerida por estilos en línea React.
   - Almacenamiento SQLite offline Android sin SQLCipher (solo `SessionVault` cifra la sesión con `AndroidKeyStore` AES-256-GCM).
   - Escenarios no cerrados del Sprint 2: **EQ-03** (ventana mensual `>= 99,5 %`), **EQ-07** (ETL/Datamart analítico separado) y ensayo físico Android **D12** (corte abrupto de energía).

---

## 7. Pasos de demostración segura para el docente

Véase el guion cronometrado completo de `10–12 minutos` con preguntas técnicas del docente y checklist previo en **[GUIA_DEFENSA_FINAL_SPRINT03.md](GUIA_DEFENSA_FINAL_SPRINT03.md)**.

---

## 8. Pendientes que NO se pueden afirmar como completados

Para mantener rigor académico y técnico absoluto, queda explícitamente declarado que **NO** están completados:

- Registro y titularidad del dominio público (`trazaagricola.com` u otro definitivo).
- Contratación, hardening y firewall de un servidor VPS Linux en producción.
- Configuración DNS, emisión de certificados TLS públicos y renovación automática ACME.
- Despliegue público operativo accesible desde Internet y pruebas de aceptación en producción.
- Cuenta externa de almacenamiento para backups (`rclone`), custodia de identidad privada `age` del propietario y política GFS.
- Configuración de GitHub Environments (`production`, `android-release`), firma productiva real de APK/AAB y publicación en tienda o canal de distribución.
- Monitoreo mensual de disponibilidad (**EQ-03**), arquitectura analítica ETL/Datamart (**EQ-07**) y ensayo físico de corte de energía móvil (**D12**).
