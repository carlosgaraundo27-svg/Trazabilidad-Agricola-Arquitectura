# SPRINT 2 · FASE 19 — Remediación del Quality Gate de SonarCloud (PR #15)

- **Proyecto:** TRAZA — Trazabilidad Agrícola (`carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`)
- **Fecha:** 2026-12-07
- **HEAD base analizado:** `3028f842103dc38f1efc07e7383efdbe73e97e09` (los 5 commits publicados permanecen intactos; todos los cambios de esta fase son aditivos locales sin commit ni push)
- **Workflow / Check Run de referencia:** Run `47744228795` · SonarCloud Check Run `146389503174` (PR #15)
- **Estado del Quality Gate remoto:** **PENDIENTE DE REANÁLISIS** (las correcciones están validadas localmente; el Quality Gate oficial de SonarCloud solo podrá declararse aprobado tras autorizar commit, push y ejecutar GitHub Actions sobre el nuevo `HEAD`).

---

## 1. Diagnóstico original del Quality Gate (SHA `3028f842`)

En la corrida `47744228795` del PR #15 los 4 jobs de validación técnica aprobaron (`jest`: SUCCESS, `verify`: SUCCESS, `compose`: SUCCESS, `laboratory`: SUCCESS), mientras que `sonar` (Check Run `146389503174`) falló el Quality Gate por **3 condiciones**:

| Métrica SonarCloud (New Code) | Valor en `3028f842` | Umbral requerido | Estado |
|---|---:|---:|---|
| `new_coverage` | **67.6 %** (`1641 / 2428`) | `>= 80 %` | **ERROR** |
| `new_security_rating` | **C** (`3`) | `A` (`1`) | **ERROR** |
| `new_reliability_rating` | **C** (`3`) | `A` (`1`) | **ERROR** |
| `new_maintainability_rating` | **A** (`1`) | `A` (`1`) | OK |
| `new_duplicated_lines_density` | **0.6 %** | `<= 3 %` | OK |
| `new_security_hotspots_reviewed` | **100.0 %** (`0` hotspots) | `100 %` | OK |

### Clasificación completa de incidencias (50 anotaciones GitHub / 171 incidencias abiertas en SonarCloud)

La API de Check Runs de GitHub limita a 50 las anotaciones mostradas en el check (`42 warning`, `8 failure`), correspondientes a una muestra de las **171 incidencias abiertas** en SonarCloud para el PR #15 (`2 VULNERABILITY`, `1 BUG`, `168 CODE_SMELL`, `0 SECURITY_HOTSPOT`).

#### A. Incidencias que causaron Security Rating C (`2` vulnerabilidades)

| Key | Regla | Tipo | Severidad / Impacto | Archivo y línea | Mensaje SonarCloud | Estado inicial |
|---|---|---|---|---|---|---|
| `AaJOq7hZSbZruZ2gqClN` | `xml:S6358` | `VULNERABILITY` | `MAJOR` / `SECURITY:MEDIUM` | `clients/android_b/android/app/src/debug/AndroidManifest.xml:8` | `Make sure backup of application data is safe here.` | `OPEN` |
| `AaJOq7hZSbZruZ2gqClM` | `xml:S5332` | `VULNERABILITY` | `MINOR` / `SECURITY:LOW` | `clients/android_b/android/app/src/debug/AndroidManifest.xml:8` | `Make sure allowing clear-text traffic is safe here.` | `OPEN` |

#### B. Incidencias que causaron Reliability Rating C (`1` BUG + `3` CODE_SMELL con impacto `RELIABILITY`)

| Key | Regla | Tipo | Severidad / Impacto | Archivo y línea | Mensaje SonarCloud | Estado inicial |
|---|---|---|---|---|---|---|
| `AaJOq7hBSbZruZ2gqClA` | `javascript:S9383` | `BUG` | `MAJOR` / `RELIABILITY:MEDIUM` | `web/publication/PublicationAdmin.jsx:101` | `Promises must be awaited, end with a call to .catch, end with a call to .then with a rejection handler or be explicitly marked as ignored with the 'void' operator.` | `OPEN` |
| `AaJOq7hCSbZruZ2gqClB` | `javascript:S8786` | `CODE_SMELL` | `MAJOR` / `RELIABILITY:MEDIUM` | `web/displayFormat.js:37` | `Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.` | `OPEN` |
| `AaJOq7hCSbZruZ2gqClC` | `javascript:S8786` | `CODE_SMELL` | `MAJOR` / `RELIABILITY:MEDIUM` | `web/displayFormat.js:52` | `Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking.` | `OPEN` |
| `AaJOq7fuSbZruZ2gqCkm` | `javascript:S6772` | `CODE_SMELL` | `MAJOR` / `RELIABILITY:LOW, MAINTAINABILITY:MEDIUM` | `web/intake/ReceiptForm.jsx:78` | `Ambiguous spacing before next element input` | `OPEN` |

#### C. Incidencias de mantenibilidad `CRITICAL / HIGH` (`24`, no bloquean Quality Gate porque `new_maintainability_rating = A`)
- `web/components/Dashboard.jsx`: `19` `javascript:S2004` (anidamiento > 5 niveles) + `1` `javascript:S3776` (complejidad cognitiva) — **resueltas de forma colateral** al extraer la carga y agregación de métricas a `web/components/dashboardMetrics.js`.
- `web/main.jsx`: `1` `javascript:S3776`.
- `clients/android_b/lib/{main,session,transport}.dart`: `3` `dart:S3776`.

#### D. Incidencias secundarias (`141`, no bloquean Quality Gate)
- `102` `dart:S2260` (el runner Ubuntu del job `sonar` no instala Flutter SDK, por lo que el analizador Dart de Sonar reporta imports `package:flutter/*` como no resueltos; `flutter analyze` y `flutter test` aprueban sin hallazgos).
- `18` `javascript:S9382` (`await` secuencial intencional en `scripts/sprint02/run-lab.js`), `8` `javascript:S3358`, `4` `css:S7924`, `2` `javascript:S7780`, `1` `javascript:S6819`, `1` `javascript:S4624`, `1` `javascript:S3800`, `1` `javascript:S6582`, `1` `css:S9440`, `1` `dart:S3358`, `1` `dart:S107`.

---

## 2. Auditoría de cobertura de código nuevo (causa raíz de 67.6 %)

En `3028f842`, SonarCloud contabilizó **37 archivos** con líneas/condiciones nuevas por cubrir (`2165` líneas + `263` condiciones = `2428` ítems; `1641` cubiertos = `67.59 %`).

**Causa raíz identificada:**
1. `sonar-project.properties` importa `coverage/jest/lcov.info`, `coverage/jest-tools/lcov.info` y `coverage/lab/lcov.info`.
2. `jest.config.js` recolectaba únicamente `collectCoverageFrom: ["server/**/*.js"]`, y `c8` en el job `jest` incluía `server/**`, `scripts/**` y `*.js`.
3. En consecuencia, **todos los archivos nuevos y modificados en `web/**/*.js` (`189` líneas nuevas) y `web/**/*.jsx` (`326` líneas nuevas) — 515 líneas nuevas en total (70 % de todas las líneas sin cubrir)** — llegaban a SonarCloud con **`0.0 %` de cobertura**, aun cuando la lógica pura ya era ejercitada por pruebas unitarias y E2E.
4. Adicionalmente, `scripts/sprint02/qr-load.js` (`129` líneas) es un script de `k6` (motor Goja, no Node/V8), y `clients/android_b/lib/{main,session}.dart` aportan `19` líneas sin reporte LCOV Dart en CI de Sprint 2.

---

## 3. Correcciones efectuadas (causa raíz, sin supresiones ni exclusiones)

No se utilizó `// NOSONAR`, `sonar.issue.ignore`, exclusiones de cobertura ni cambios a umbrales del Quality Gate ni a `.github/workflows/ci.yml` o `sonar-project.properties`.

### 3.1 Seguridad (Security Rating `C -> A`)
1. **`clients/android_b/android/app/src/debug/AndroidManifest.xml`** (`xml:S6358` y `xml:S5332`):
   - Se declaró explícitamente `android:allowBackup="false"` (coherente con `src/main/AndroidManifest.xml`), cerrando la extracción de datos vía `adb backup` en builds Debug y resolviendo `xml:S6358` (`MAJOR`).
   - Se reemplazó el permiso global `android:usesCleartextTraffic="true"` por `android:usesCleartextTraffic="false"` combinado con `android:networkSecurityConfig="@xml/network_security_config_debug"`, eliminando `xml:S5332` (`MINOR`) y evitando tráfico HTTP hacia cualquier dominio externo incluso en Debug.
2. **`clients/android_b/android/app/src/debug/res/xml/network_security_config_debug.xml`** (nuevo):
   - Define `<base-config cleartextTrafficPermitted="false" />` y restringe `cleartextTrafficPermitted="true"` únicamente a los hosts de desarrollo local `10.0.2.2`, `127.0.0.1` y `localhost` (`includeSubdomains="false"`). Release (`src/main/AndroidManifest.xml`) no referencia este archivo y mantiene cleartext totalmente bloqueado.
3. **Prueba de seguridad añadida:** `clients/android_b/test/api_origin_test.dart` incorpora una prueba automatizada que verifica las invariantes de `main/AndroidManifest.xml`, `debug/AndroidManifest.xml` y `network_security_config_debug.xml` (`40/40` Flutter).

### 3.2 Confiabilidad (Reliability Rating `C -> A`)
1. **`web/publication/PublicationAdmin.jsx:101`** (`javascript:S9383`, `BUG`):
   - `load(item.lotId)` (función `async` que ya encapsula errores en `try/catch/finally`) se invocó explícitamente con `void load(item.lotId);` dentro de `discardPendingAndReload()`.
2. **`web/displayFormat.js:37` y `:52`** (`javascript:S8786`, ReDoS por backtracking superlineal):
   - Se sustituyeron `/^productor(?:a)?\s+fictici[oa]\s+(.+)$/i` y `/^parcela\s+ficticia\s+(.+)$/i` por segmentación lineal $O(n)$ por tokens (`trimmed.split(/\s+/)`), eliminando todo riesgo de backtracking superlineal y preservando el formato exacto de nombres reales y ficticios.
3. **`web/intake/ReceiptForm.jsx:78`** (`javascript:S6772`):
   - Se encapsuló el texto del `<label>` en `<span>Referencia de recepción</span>` antes de `<input name="reference" ... />`, eliminando el espaciado ambiguo y conservando compatibilidad total con `getByLabel` en Playwright E2E.

### 3.3 Cobertura real del frontend en Jest (`67.6 % -> 84.35 %` proyectado)
1. **`jest.config.js`** y soporte de transformación JSX sin dependencias externas nuevas:
   - Se amplió `collectCoverageFrom` a `["server/**/*.js", "web/**/*.js", "web/**/*.jsx"]` (ampliación real de medición, **cero exclusiones**).
   - Se añadieron `tests/jest/support/jsx-transform.cjs` (usando `transformWithOxc` ya incluido en `vite@8.3.8` con source maps reales para V8 LCOV) y `tests/jest/support/asset-stub.js` (para imports `.css`/`.jpg`).
2. **Refactorización limpia para testabilidad y menor complejidad (sin alterar comportamiento):**
   - `web/components/dashboardMetrics.js` y `web/components/Dashboard.jsx`: se extrajeron `loadDashboardMetrics`, `buildDashboardCards`, `buildDashboardBreakdowns` y `DashboardView`, eliminando además las `19` incidencias críticas `javascript:S2004` y `1` `javascript:S3776` en `Dashboard.jsx`.
   - `web/publication/PublicationAdmin.jsx`: se extrajeron las vistas puras `PublicationListView` y `PublicationDetailView`.
   - `web/logistics/Logistics.jsx`: se extrajo la vista pura `LogisticsDataView`.
   - `web/main.jsx`: se exportaron `Field`, `Select`, `Login`, `Admin`, `Harvest` y `App` y se protegió el montaje `createRoot` con guardia SSR-safe `typeof document !== "undefined"`.
3. **Nuevas suites de pruebas reales en Jest (`+17` pruebas, `100 -> 117`):**
   - `tests/jest/web-logic.test.js`: pruebas unitarias y de regresión (incluyendo prueba anti-ReDoS con 40.000 espacios en `<200 ms`) sobre `dateValidation.js`, `displayFormat.js`, `dashboardMetrics.js`, `intakeIntent.js`, `captureHelpers.js`, `api.js`, `sessionState.js` y `publicationPagination.js`.
   - `tests/jest/web-components.test.js`: pruebas de renderizado React real (`react-dom/server` `renderToStaticMarkup`) sobre `Icons`, `FilterBar`, `Dashboard`, `DashboardView`, `Workspace`, `Field`, `Select`, `Login`, `Admin`, `Harvest`, `App`, `ReceiptForm`, `ReceiptList`, `Lots`, `Intake`, `ObservationFields`, `QualityLotList`, `CaptureForm`, `DryDiscardFields`, `Quality`, `PublicPage`, `PublicationAdmin`, `PublicationListView`, `PublicationDetailView`, `Quantities`, `AdmissionForm`, `InventoryDetail`, `Logistics`, `LogisticsDataView`, `ReportFilters`, `ReportTable` y `ShipmentReport`.

---

## 4. Comparativa antes y después

| Indicador | Antes (`3028f842` remoto) | Después (local verificado / proyectado) |
|---|---|---|
| **Security Rating (New Code)** | **C** (`2` vulnerabilidades: `xml:S6358`, `xml:S5332`) | **A esperado** (`0` vulnerabilidades abiertas; pendiente confirmación remota SonarCloud) |
| **Reliability Rating (New Code)** | **C** (`1` BUG `S9383` + `3` smells `RELIABILITY`: `S8786` x2, `S6772`) | **A esperado** (`0` bugs / `0` smells con impacto `RELIABILITY`; pendiente confirmación remota) |
| **New Code Coverage** | **67.6 %** (`1641 / 2428` en SonarCloud; `web/` en `0.0 %`) | **84.35 % proyectado** (`5249 / 6223` combinando LCOV V8 real sobre `git diff github/main` en `web/` [`3608 / 4310` = `83.71 %`] + línea base no-web [`1641 / 1913` = `85.78 %`]) |
| **Pruebas Jest** | `9` suites · `100/100` | **`11` suites · `117/117`** (`73.49 %` líneas totales `server+web`, `84.84 %` ramas) |
| **Pruebas Flutter** | `39/39` | **`40/40`** (`+1` prueba de manifiestos Android y `network_security_config_debug.xml`) |

---

## 5. Resultados de regresión ejecutados en vivo (Fase 19)

| Suite / Verificación | Entorno | Salida | Resultado real |
|---|---|---:|---|
| `npx.cmd prettier --check` (archivos modificados/nuevos) | Local | `0` | Sin discrepancias de formato |
| `npm.cmd run check` | Local | `0` | `Sintaxis de módulos, límites de imports, OpenAPI y enlaces locales: OK` |
| `npm.cmd run build` | Local | `0` | `55 modules transformed`, `351 ms` |
| `npm.cmd test` (`node:test`) | Local | `0` | **`77/77` pasadas** (`0` fallos) |
| `node --test tests/unit/openapi-contract.test.js` | Local | `0` | **`8/8` pasadas** (`implementados=49`, `documentadas=48`) |
| `npm.cmd run test:coverage` (Jest completo) | PostgreSQL 18 efímero (`127.0.0.1:55442`, `jest_business` + `jest_http`, eliminado al cerrar) | `0` | **`11/11` suites · `117/117` pasadas** (`13.367 s`) |
| Playwright E2E (`tests/e2e/*.spec.js`) | PostgreSQL 18 (`15436`) + Redis 7 (`16382`) efímeros (`E2E_PORT=3015`, eliminados al cerrar) | `0` | **`18/18` pasadas** (`51.6 s`) |
| `flutter.bat analyze lib test` | Local Flutter SDK | `0` | `No issues found!` (`10.3 s`) |
| `flutter.bat test` | Local Flutter SDK | `0` | **`40/40` pasadas** |
| `npm.cmd audit --audit-level=high` | Local | `0` | `0` high/critical (`19 moderate` transitivas en dev) |
| `npm.cmd audit --omit=dev --audit-level=high` | Local | `0` | `found 0 vulnerabilities` |

---

## 6. Limitaciones de validación local y pendientes

1. **`SONAR_TOKEN` no presente localmente (`HAS_SONAR_TOKEN=False`):** no es posible ejecutar el escáner oficial contra SonarCloud desde este equipo sin credenciales, y conforme a la política de seguridad no se generan ni almacenan tokens en el repositorio.
2. **Validación remota pendiente:** el Quality Gate oficial de SonarCloud solo podrá verificarse como `PASSED` una vez autorizado un commit correctivo sobre `3028f842`, su push a `github/chore/preparacion-sprint02` y la ejecución completa de GitHub Actions (`jest` -> `laboratory` -> `sonar`, `verify`, `compose`) sobre el nuevo `HEAD`.
3. **Estado de servicios locales:** los contenedores persistentes (`repo-inventario-app-1`, `repo-inventario-db-1`, `repo-inventario-redis-1`) no fueron detenidos ni modificados; las bases principales permanecen intactas.
