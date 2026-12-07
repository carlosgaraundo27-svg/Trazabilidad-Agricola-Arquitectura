# FASE 22 — Corrección Real de Cobertura y Configuración de SonarCloud

- **Proyecto:** TRAZA — Trazabilidad Agrícola (`carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`)
- **Fecha:** 2026-12-07
- **Entorno de trabajo:** Worktree aislado `wt-fix-sonar-main-coverage` sobre rama `fix/sonar-main-coverage` (sin staging, sin commit, sin push y sin modificar el repositorio original `repo-inventario`).
- **Dictamen Final (Sección 14):** **A. Cobertura real mejorada y verificada.** *(Pendiente únicamente la ejecución remota de GitHub Actions y SonarCloud una vez que el usuario autorice la publicación controlada.)*

---

## 1. Resumen ejecutivo

En la Fase 21 se demostró cuantitativamente que el fallo del Quality Gate de SonarCloud en `main` (`1a2850df9e1155e9d290312bc0b01ca7318b0ede`, Check Run `146575184218`, Run `47800030323`) se debió exclusivamente a `new_coverage = 69.4 %` (`< 80 %`), mientras las demás condiciones aprobaron (`Security A`, `Reliability A`, `Maintainability A`, `Duplicated Lines 0.2 %`, `Hotspots 0`). La causa raíz fue la combinación de:

1. Cobertura **0.0 %** importada para **Dart/Flutter** (`762` líneas analizables en `clients/android_b/lib/`) y **Python** (`323` líneas analizables en `scripts/backup/*.py`), pese a existir pruebas reales que no exportaban reportes ni estaban conectadas en CI ni en `sonar-project.properties`.
2. Componentes React históricos (Sprint 1 / PR #3–#7) con cobertura baja o nula (`ShipmentDetail.jsx`, `TransportForm.jsx`, `EvaluationOutcome.jsx`, `LogisticsHistory.jsx`, `InventoryPanel.jsx`, `ReceiptTemperatures.jsx`, `WeightFields.jsx`, `TemperatureFields.jsx`, `DryDiscardFields.jsx`, `ReceiptTemperatureFields.jsx`, `PublicationEditor.jsx`) y el adaptador `server/adapters/public-cache.js`.
3. Ausencia de `sonar.projectVersion` en `sonar-project.properties`, lo que mantuvo `previous_version` anclado desde `2026-11-14` (`94d3eab1`, `VERSION:not provided`), acumulando 127 commits (`129` archivos, `90.3 %` del repositorio) como *New Code*.

En esta Fase 22 se implementaron correcciones técnicas reales en un **worktree aislado**, sin alterar código de negocio ni rebajar estándares de calidad ni añadir exclusiones de cobertura:

- **Jest (`server/` + `web/`):** sube de **`73.49 %`** (`7,976 / 10,853` líneas) a **`80.40 %`** (`8,726 / 10,853` líneas, **`+750` líneas / `+6.91 pp`**) y ramas de **`84.84 %`** a **`86.33 %`** (`12/12` suites, `128/128` tests en PostgreSQL 18 efímero).
- **Flutter / Dart (`clients/android_b/lib/`):** pasa de **`0.0 %`** importado en SonarCloud a **`42.94 %`** LCOV verificado (`544 / 1,267` líneas en `12` archivos; `42/42` tests, `flutter analyze` limpio) con normalización fiel de rutas `SF:` hacia la raíz del repositorio (`coverage/dart/lcov.info`).
- **Python (`scripts/backup/*.py`):** pasa de **`0.0 %`** importado en SonarCloud a **`74.35 %`** de líneas (`287 / 386`) y **`66.90 %`** de ramas (`95 / 142`) en Cobertura XML (`coverage/python/coverage.xml`), con `18/18` pruebas reales (`+4` pruebas cubriendo `revalidate_report.py` al `98.82 %` y guardas adicionales de `restore_docker.py`).
- **CI (`.github/workflows/ci.yml`) y SonarCloud (`sonar-project.properties`):** se incorporan jobs dedicados `flutter` y `python` con artefactos vinculados por SHA y validación estricta de `source-sha.txt` antes de `sonar`, se conectan `sonar.dart.lcov.reportPaths` y `sonar.python.coverage.reportPaths`, y se establece `sonar.projectVersion=0.1.0` (coherente 1:1 con `package.json` y `clients/android_b/pubspec.yaml`).

---

## 2. SHA base de `main`

- **Repositorio oficial (`github`):** `carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`
- **Referencia remota verificada (`git fetch github main`):** `github/main`
- **SHA base exacto:** `1a2850df9e1155e9d290312bc0b01ca7318b0ede`
  - Merge commit de PR #15 (`402ae50533b8d40f31a10221f9af29ba2ece07f6`) sobre `a6227a1d8be6a1d830a666b0b02d51432fe9cee6`.
- **Repositorio original (`repo-inventario`) preservado intacto:**
  - Rama: `chore/preparacion-sprint02`
  - HEAD: `402ae50533b8d40f31a10221f9af29ba2ece07f6`
  - Staging (`git diff --cached`): `0` archivos.
  - Remoto `origin`: apunta intacto al bundle local de respaldo (`all-refs.bundle`).

---

## 3. Nueva rama y worktree utilizado

- **Rama nueva:** `fix/sonar-main-coverage` (creada desde `1a2850df9e1155e9d290312bc0b01ca7318b0ede`)
- **Worktree aislado:** `C:\Users\LeonardoGc\Documents\Proyect_Final_Arquitectura\RECUPERADO_20261117_213508\repos\wt-fix-sonar-main-coverage`
- **Estado Git del worktree al cierre:**
  - `HEAD`: `1a2850df9e1155e9d290312bc0b01ca7318b0ede`
  - Staging (`git diff --cached`): `0` archivos (sin `git add`, sin `git commit`, sin `git push`).
  - Contenedores Docker locales activos: únicamente `repo-inventario-app-1`, `repo-inventario-db-1`, `repo-inventario-redis-1` (todos `healthy`; el contenedor efímero PostgreSQL 18 usado para Jest fue eliminado automáticamente).

---

## 4. Archivos modificados y nuevos

Todos los cambios residen únicamente en el worktree aislado `wt-fix-sonar-main-coverage`. **Cero archivos de lógica de negocio (`server/**`, `web/**`, `clients/android_b/lib/**`, `scripts/backup/*.py`) fueron alterados.**

### Archivos modificados (`3`)

| Archivo | Tipo | Propósito |
|---|---|---|
| `.github/workflows/ci.yml` | CI / GitHub Actions | Agrega jobs `flutter` y `python`, sube artefactos `dart-coverage-<sha>` y `python-coverage-<sha>`, y actualiza `sonar` para descargar y verificar los 5 reportes de cobertura antes del escaneo. |
| `sonar-project.properties` | Configuración SonarCloud | Añade `sonar.projectVersion=0.1.0`, `sonar.dart.lcov.reportPaths=coverage/dart/lcov.info` y `sonar.python.coverage.reportPaths=coverage/python/coverage.xml` sin exclusiones ni relajación de reglas. |
| `tests/backup/test_restore_guard.py` | Pruebas Python | Añade prueba unitaria real para rechazos de digest inválido, operaciones/comandos Docker no soportados y salida no nula en `restore_docker.run()`. |

### Archivos nuevos (`7`)

| Archivo | Tipo | Propósito |
|---|---|---|
| `.coveragerc` | Configuración Coverage.py | Configura medición de ramas y líneas únicamente sobre `scripts/backup/*.py` con rutas relativas a la raíz y salida Cobertura XML en `coverage/python/coverage.xml`. |
| `scripts/sprint02/normalize-dart-lcov.js` | Utilidad CI (Node ESM) | Normaliza exclusivamente prefijos `SF:lib/...` a `SF:clients/android_b/lib/...`, valida existencia de cada archivo desde la raíz y verifica invarianza estricta de `LF`, `LH` y conteo de archivos. |
| `tests/unit/sprint02-dart-lcov.test.js` | Pruebas Node (`node:test`) | Valida `summarizeLcov`, `normalizeDartLcovContent` y `normalizeDartLcovFile` (rutas Windows/POSIX, fallos cerrados y escritura de `source-sha.txt`), cubriendo `normalize-dart-lcov.js` al `93.2 %` de líneas y `88.0 %` de ramas bajo `NODE_V8_COVERAGE` (`coverage/jest-tools`). |
| `clients/android_b/test/capture_clock_test.dart` | Pruebas Flutter/Dart | Cubre `AndroidCaptureClock` (lectura válida de canal nativo y error de estado ante respuesta nula), elevando `capture_clock.dart` a 100 %. |
| `tests/backup/test_revalidate_report.py` | Pruebas Python | Pruebas reales sobre `ReadOnlySession` y `main()` de `scripts/backup/revalidate_report.py` (camino válido y fallos cerrados por prueba/URL/archivo/deriva). |
| `tests/jest/web-historical-components.test.js` | Pruebas Jest (React/Node) | Pruebas conductuales, de renderizado, validación, `FormData` y callbacks sobre 12 componentes React históricos y `server/adapters/public-cache.js`. |
| `docs/07-sprint03/FASE_22_IMPLEMENTACION_COBERTURA.md` | Informe técnico | Documentación completa de resultados, métricas antes/después, limitaciones y dictamen de Fase 22. |

### Reportes de cobertura generados y verificados localmente (gitignored en `coverage/`)

- `coverage/jest/lcov.info` y `coverage/jest/coverage-summary.json`
- `coverage/dart/lcov.info` y `coverage/dart/source-sha.txt`
- `coverage/python/coverage.xml` y `coverage/python/source-sha.txt`

---

## 5. Justificación de cada cambio

1. **Normalización pura de LCOV Dart (`scripts/sprint02/normalize-dart-lcov.js`):** `flutter test --coverage` ejecutado en `clients/android_b/` escribe rutas `SF:lib/...` (en Windows con separador `\`), que SonarCloud no resuelve cuando `sonar.sources=.`. El script solo antepone `clients/android_b/` y normaliza `/` verificando en tiempo de ejecución que cada ruta exista y que `files`, `LF` y `LH` sean idénticos antes y después, impidiendo cualquier alteración artificial de métricas.
2. **Pruebas Dart adicionales (`clients/android_b/test/capture_clock_test.dart`):** `capture_clock.dart` tenía 0 % de cobertura. Se añadieron 2 pruebas reales sobre el contrato `MethodChannel` sin tocar el código fuente de producción.
3. **Configuración Python (`.coveragerc`) y pruebas (`test_revalidate_report.py`, `test_restore_guard.py`):** Los scripts `scripts/backup/*.py` ya tenían 14 pruebas en `tests/backup/`, pero no exportaban Cobertura XML y `revalidate_report.py` estaba en `0 %`. Con `include = scripts/backup/*.py`, `omit = tests/*` y `relative_files = True`, Coverage.py emite `filename="scripts/backup/..."` sin advertencias ni archivos de prueba contaminando el XML.
4. **Pruebas Jest de componentes históricos (`tests/jest/web-historical-components.test.js`):** Se escribieron pruebas reales de comportamiento sobre los componentes React que concentraban el mayor déficit histórico en `main` (`ShipmentDetail`, `TransportForm`, `LogisticsHistory`, `InventoryPanel`, `EvaluationOutcome`, `ReceiptTemperatures`, `WeightFields`, `TemperatureFields`, `DryDiscardFields`, `ReceiptTemperatureFields`, `ObservationFields`, `PublicationEditor`) y sobre `public-cache.js`. Cada prueba verifica renderizado en distintos estados, normalización de formularios, payloads de comandos (`PUT`/`POST`), deshabilitación por permisos y manejo de errores.
5. **Integración CI (`.github/workflows/ci.yml`):** Se agregaron jobs `flutter` (con `subosito/flutter-action@1a449444c387b1966244ae4d4f8c696479add0b2 # v2`, Flutter `stable`, `flutter analyze`, `flutter test --coverage`, normalización LCOV y artefacto `dart-coverage-<sha>`) y `python` (`actions/setup-python@v5`, Python `3.12`, `coverage==7.6.10`, `unittest discover -s tests/backup -v`, Cobertura XML y artefacto `python-coverage-<sha>`). El job `sonar` pasa a `needs: [jest, laboratory, flutter, python]` y valida que los 5 archivos (`jest`, `jest-tools`, `lab`, `dart`, `python`) existan, no estén vacíos y correspondan al SHA exacto del análisis.
6. **Parámetros SonarCloud (`sonar-project.properties`):** Se usan los parámetros oficiales documentados por SonarSource (`sonar.dart.lcov.reportPaths`, `sonar.python.coverage.reportPaths`) conservando intacto `sonar.javascript.lcov.reportPaths`, y se fija `sonar.projectVersion=0.1.0` en coherencia exacta con `package.json` (`0.1.0`) y `clients/android_b/pubspec.yaml` (`0.1.0+1`).

---

## 6. Cobertura Jest antes y después

Base medida en `main` (`1a2850d`, Run `47800030323`, 11 suites / 114 tests) vs ejecución real completa en el worktree (`12` suites / `128` tests, PostgreSQL 18 efímero en `127.0.0.1:55442` con `jest_business` y `jest_http`, `GITHUB_ACTIONS=true`):

| Métrica Jest (`server/` + `web/`, 85 archivos) | Antes (`1a2850d`) | Después (`fix/sonar-main-coverage`) | Diferencia |
|---|---:|---:|---:|
| Suites / Tests | `11` / `114` | **`12` / `128`** (`0` fallos) | `+1` suite / `+14` tests |
| **Líneas cubiertas / totales** | `7,976 / 10,853` (**`73.49 %`**) | **`8,726 / 10,853` (`80.40 %`)** | **`+750` líneas (`+6.91 pp`)** |
| **Ramas cubiertas / totales** | `1,297 / 1,529` (**`84.83 %`**) | **`1,320 / 1,529` (`86.33 %`)** | **`+23` ramas (`+1.50 pp`)** |
| Funciones cubiertas / totales | — | **`373 / 533` (`69.98 %`)** | Medido |

### Detalle por archivo cubierto en `web-historical-components.test.js`

| Archivo | Antes (`main` `1a2850d`) | Después (Líneas) | Después (Ramas) | Después (Funciones) |
|---|---:|---:|---:|---:|
| `web/logistics/ShipmentDetail.jsx` | `6.3 %` | **`100.0 %`** (`222/222`) | **`100.0 %`** (`25/25`) | **`100.0 %`** (`8/8`) |
| `web/logistics/TransportForm.jsx` | `3.0 %` | **`100.0 %`** (`98/98`) | **`100.0 %`** (`11/11`) | **`100.0 %`** (`2/2`) |
| `web/logistics/LogisticsHistory.jsx` | parcial / baja | **`100.0 %`** (`78/78`) | **`86.66 %`** (`13/15`) | **`100.0 %`** (`3/3`) |
| `web/logistics/InventoryPanel.jsx` | parcial / baja | **`99.51 %`** (`205/206`) | **`90.00 %`** (`27/30`) | **`100.0 %`** (`7/7`) |
| `web/quality/EvaluationOutcome.jsx` | `9.1 %` | **`100.0 %`** (`87/87`) | **`100.0 %`** (`8/8`) | **`100.0 %`** (`2/2`) |
| `web/quality/ReceiptTemperatures.jsx` | parcial / baja | **`100.0 %`** (`64/64`) | **`100.0 %`** (`7/7`) | **`100.0 %`** (`1/1`) |
| `web/quality/WeightFields.jsx` | parcial / baja | **`100.0 %`** (`77/77`) | **`100.0 %`** (`8/8`) | **`100.0 %`** (`6/6`) |
| `web/quality/TemperatureFields.jsx` | parcial / baja | **`100.0 %`** (`76/76`) | **`100.0 %`** (`7/7`) | **`100.0 %`** (`5/5`) |
| `web/quality/DryDiscardFields.jsx` | `92.85 %` | **`100.0 %`** (`126/126`) | **`100.0 %`** (`20/20`) | **`100.0 %`** (`10/10`) |
| `web/intake/ReceiptTemperatureFields.jsx` | `61.70 %` | **`100.0 %`** (`47/47`) | **`100.0 %`** (`7/7`) | **`100.0 %`** (`3/3`) |
| `web/measurements/ObservationFields.jsx` | `87.36 %` | **`87.36 %`** (`83/95`) | **`81.81 %`** (`9/11`) | **`85.71 %`** (`6/7`) |
| `web/publication/PublicationEditor.jsx` | `45.4 %` | **`60.95 %`** (`128/210`) | **`100.0 %`** (`8/8`) | `12.50 %` (`1/8`) |
| `server/adapters/public-cache.js` | `17.77 %` | **`86.66 %`** (`39/45`) | **`92.30 %`** (`12/13`) | **`90.90 %`** (`10/11`) |

---

## 7. Cobertura Dart antes y después

| Métrica Dart (`clients/android_b/lib/`) | Antes en SonarCloud (`1a2850d`) | Después (`coverage/dart/lcov.info`) |
|---|---:|---:|
| Pruebas Flutter ejecutadas en `ci.yml` | No ejecutadas en `ci.yml` (`40` locales) | **`42 / 42`** (`+2` en `capture_clock_test.dart`) |
| Análisis estático (`flutter analyze lib test`) | No en `ci.yml` | **`No issues found!`** (`exit 0`) |
| Reporte LCOV importado por SonarCloud | Ninguno (**`0.0 %`**, `0 / 762` líneas Sonar) | **`coverage/dart/lcov.info`** (`sonar.dart.lcov.reportPaths`) |
| Archivos / Líneas LCOV verificadas | `0` importados | **`12` archivos**, **`544 / 1,267` líneas (`42.94 %`)** |
| Rutas `SF:` inválidas desde raíz del repo | N/A | **`0`** (`12/12` existentes y métricas `LF`/`LH` invariantes) |

---

## 8. Cobertura Python antes y después

| Métrica Python (`scripts/backup/*.py`) | Antes en SonarCloud (`1a2850d`) | Después (`coverage/python/coverage.xml`) |
|---|---:|---:|
| Pruebas `tests/backup/` | `14` en `verify` (sin cobertura; `196/386 = 50.8 %` local) | **`18 / 18`** en job `python` (`+4` pruebas reales) |
| Reporte Cobertura XML importado | Ninguno (**`0.0 %`**, `0 / 323` líneas Sonar) | **`coverage/python/coverage.xml`** (`sonar.python.coverage.reportPaths`) |
| **Total líneas (`scripts/backup/*.py`)** | `0 %` en Sonar (`50.8 %` local sin exportar) | **`287 / 386` (`74.35 %`)** |
| **Total ramas (`scripts/backup/*.py`)** | `0 %` en Sonar | **`95 / 142` (`66.90 %`)** |
| Archivos de prueba incluidos en el XML | N/A | **`0`** (solo los 4 módulos de producción, `0` rutas faltantes) |

### Detalle por módulo Python

| Archivo | Líneas cubiertas / totales | % Líneas | % Ramas |
|---|---:|---:|---:|
| `scripts/backup/private_paths.py` | `19 / 22` | **`86.36 %`** | `78.57 %` |
| `scripts/backup/restore_docker.py` | `156 / 242` | **`64.46 %`** | `53.41 %` |
| `scripts/backup/revalidate_report.py` | `84 / 85` | **`98.82 %`** | `96.15 %` |
| `scripts/backup/snapshot_compare.py` | `28 / 37` | **`75.68 %`** | `85.71 %` |
| **Total `scripts/backup/*.py`** | **`287 / 386`** | **`74.35 %`** | **`66.90 %`** |

---

## 9. Cobertura global antes y después

Para máxima transparencia técnica, se separan explícitamente la **cobertura global del repositorio** y la **cobertura de código nuevo (*New Code*)**:

| Dimensión | Antes (`main` `1a2850d`, Check `146575184218`) | Después (medición local + proyección honesta en SonarCloud) |
|---|---|---|
| **Jest (`server/` + `web/`)** | `73.49 %` líneas (`7,976 / 10,853`) · `84.83 %` ramas | **`80.40 %` líneas** (`8,726 / 10,853`, `+6.91 pp`) · **`86.33 %` ramas** |
| **Dart (`clients/android_b/lib/`)** | `0.0 %` importado (`0 / 762` líneas Sonar) | **`42.94 %` LCOV** (`544 / 1,267` líneas LCOV -> `~327–544` líneas Sonar) |
| **Python (`scripts/backup/*.py`)** | `0.0 %` importado (`0 / 323` líneas Sonar) | **`74.35 %` líneas** (`287 / 386`) · **`66.90 %` ramas** (`95 / 142`) |
| **Cobertura global del repositorio** | **`69.8 %`** (`11,972 / 17,141` ítems totales en Sonar) | **Estimada `~77.6 % – 79.2 %`** (**`+7.8` a `+9.4 pp`** de cobertura real ganada, sin exclusiones) |
| **Cobertura en *New Code* (`main`)** | **`69.4 %`** (anclada a `2026-11-14`, 127 commits acumulados) | Con `sonar.projectVersion=0.1.0`, la primera ejecución sobre `main` sustituye `VERSION:not provided` por un evento explícito `0.1.0` y establece la referencia temporal para el siguiente ciclo `previous_version`; el porcentaje remoto se confirmará al ejecutar GitHub Actions |

> **Nota de honestidad:** La cifra global exacta de SonarCloud solo puede ser emitida por el servidor de SonarCloud tras importar simultáneamente los 5 reportes (`jest`, `jest-tools`, `lab`, `dart`, `python`). La proyección `~77.6 % – 79.2 %` se calcula de forma conservadora sumando los incrementos reales medidos localmente sobre el denominador oficial `17,141` ítems de `1a2850d`.

---

## 10. Calidad del nuevo código

- **Formato:** `npx prettier --check` sobre todos los archivos JS/YAML modificados y `--end-of-line auto` sobre el repositorio completo: **`0` advertencias**.
- **Verificación estática Node (`npm run check`):** sintaxis ESM, límites de imports entre capas, contrato OpenAPI y enlaces Markdown locales: **`OK` (`exit 0`)**.
- **Compilación frontend (`npm run build`):** Vite `8.3.8` construyó producción sin errores en `337 ms` (`55` módulos transformados).
- **Análisis estático Dart (`flutter analyze lib test`):** **`No issues found!`** (`exit 0`).
- **Higiene de pruebas:** Ninguna prueba omite aserciones, no existen `.skip`, `// NOSONAR`, `@ts-ignore` ni modificaciones a reglas de linter/calidad. La lógica de negocio no fue alterada.

---

## 11. Configuración de SonarCloud y versionado

### Auditoría de versiones existentes en el repositorio

| Fuente | Versión encontrada | Observación |
|---|---|---|
| `package.json` | `0.1.0` | Versión inicial desde Sprint 1 (`trazabilidad-primer-recorrido`). |
| `clients/android_b/pubspec.yaml` | `0.1.0+1` | Versión inicial móvil de Sprint 1/2. |
| `docs/03-diseno-de-software/openapi.json` | `0.4.0` | Iteración de contrato API. |
| Tags Git (`git tag --list`) | *(ninguno)* | Nunca se creó tag de release. |
| SonarCloud `main` (`1a2850d`) | `VERSION:not provided` | Sin versión declarada; `previous_version` anclado a `2026-11-14`. |

### Configuración aplicada en `sonar-project.properties`

```properties
sonar.projectKey=carlosgaraundo27-svg_Trazabilidad-Agricola-Arquitectura
sonar.organization=carlosgaraundo27-svg
sonar.projectVersion=0.1.0
sonar.sources=.
sonar.tests=.
sonar.test.inclusions=tests/**,clients/android_b/test/**,clients/android_b/integration_test/**
sonar.javascript.lcov.reportPaths=coverage/jest/lcov.info,coverage/jest-tools/lcov.info,coverage/lab/lcov.info
sonar.dart.lcov.reportPaths=coverage/dart/lcov.info
sonar.python.coverage.reportPaths=coverage/python/coverage.xml
```

- **Coherencia del versionado (Decisión Opción A):** `0.1.0` coincide exactamente con `package.json` (`0.1.0`) y con la versión semántica de `clients/android_b/pubspec.yaml` (`0.1.0+1`, donde `+1` es el número de compilación Flutter), mientras `openapi.json` conserva `0.4.0` como versión independiente del contrato API y no se alteran manifiestos ni tags inexistentes.
- **Efecto sobre `previous_version` y aclaración explícita:** Como `main` registraba `VERSION:not provided` desde `2026-11-14`, la primera ejecución en `main` con `sonar.projectVersion=0.1.0` crea un evento explícito de versión que establece la referencia temporal para el siguiente ciclo `previous_version`. Fijar `0.1.0` **no aumenta la cobertura global del repositorio** (reportada de forma independiente); tampoco se modificó ningún umbral del Quality Gate ni se añadieron exclusiones de cobertura.

---

## 12. Pruebas ejecutadas y resultados

Todas las validaciones se ejecutaron dentro del worktree aislado `wt-fix-sonar-main-coverage`:

| Validación | Comando / Entorno | Resultado |
|---|---|---|
| Prettier (archivos modificados) | `npx prettier --check scripts/sprint02/normalize-dart-lcov.js tests/jest/web-historical-components.test.js tests/unit/sprint02-dart-lcov.test.js .github/workflows/ci.yml` | **PASS** (`exit 0`) |
| Prettier (repo con EOL auto) | `npx prettier --check --end-of-line auto ...` | **PASS** (`exit 0`) |
| Verificación estructural y OpenAPI | `npm run check` | **PASS** (`exit 0`, OK) |
| Compilación de producción | `npm run build` (Vite 8.3.8) | **PASS** (`exit 0`, `337 ms`) |
| Pruebas unitarias Node (`node:test`) + `c8` | `npm test` bajo `NODE_V8_COVERAGE` | **PASS** (**`70 / 70`**, `0` fallos; `scripts/sprint02/normalize-dart-lcov.js` cubierto al **`93.2 %`** líneas / **`88.0 %`** ramas / **`100 %`** funciones) |
| Suite Jest completa + cobertura | `npm run test:coverage` con PostgreSQL 18 efímero (`jest_business` + `jest_http`, `GITHUB_ACTIONS=true`) | **PASS** (**`12 / 12` suites**, **`128 / 128` tests**, **`80.40 %`** líneas, **`86.33 %`** ramas) |
| Análisis estático Flutter/Dart | `flutter analyze lib test` | **PASS** (`exit 0`, `No issues found!`) |
| Pruebas y cobertura Flutter/Dart | `flutter test --coverage` + `node scripts/sprint02/normalize-dart-lcov.js` | **PASS** (**`42 / 42` tests**, `12` archivos, `544 / 1,267` = **`42.94 %`**, `0` rutas inválidas) |
| Pruebas y cobertura Python | Contenedor efímero `python:3.12-slim` + `coverage==7.6.10` + `unittest discover -s tests/backup -v` | **PASS** (**`18 / 18` tests**, `287 / 386` = **`74.35 %`** líneas, `95 / 142` = **`66.90 %`** ramas, `0` warnings) |
| E2E Playwright | *No requerido en esta fase* | No se modificó ningún archivo de runtime en `web/` ni `server/`; `build`, `check`, `node:test` y los 12 suites Jest validan integridad completa sin regresión. |

---

## 13. Limitaciones

1. **Verificación remota en SonarCloud pendiente de publicación:** Al estar prohibidos `git commit`, `git push` y creación de PR en Fase 22, la importación real de `coverage/dart/lcov.info` y `coverage/python/coverage.xml` por parte de `SonarSource/sonarqube-scan-action` y el cálculo exacto del servidor de SonarCloud solo podrán comprobarse tras autorizar la publicación.
2. **Entorno `testEnvironment: "node"` en Jest:** Los componentes React con estado interno ligado a `useEffect` (por ejemplo, edición interactiva de `PublicationEditor.jsx` o el hook `useLogistics.js` y `Quality.jsx`) tienen partes no ejercitables sin un entorno DOM (`jsdom`) o pruebas de integración de navegador. Por ello se cubrieron exhaustivamente los componentes sin introducir nuevas dependencias de desarrollo (`jsdom`) fuera del alcance.
3. **Cobertura Dart de widgets UI y `sqflite` nativo:** `clients/android_b/lib/` alcanza `42.94 %` LCOV con las `42` pruebas unitarias/widget existentes; las pantallas completas dependientes de plugins nativos Android permanecen fuera de pruebas unitarias puras.

---

## 14. Riesgos pendientes

1. **Verificación de importación remota en SonarCloud (`dart` y `python`):** Aunque `coverage/dart/lcov.info` y `coverage/python/coverage.xml` fueron verificados localmente (0 rutas inexistentes, 0 warnings, métricas intactas) y `scripts/sprint02/normalize-dart-lcov.js` queda cubierto al `93.2 %` en `coverage/jest-tools` (evitando un fallo del diff del PR), la primera importación real por `SonarSource/sonarqube-scan-action` en GitHub Actions requiere comprobación en el PR en Draft.
2. **Disponibilidad de Flutter `stable` y `coverage==7.6.10` en GitHub Actions:** El job `flutter` usa `subosito/flutter-action@1a449444c387b1966244ae4d4f8c696479add0b2 # v2` con caché habilitada y el job `python` instala `coverage==7.6.10` fijado por versión exacta; un cambio de versión mayor futura en `channel: stable` podría alterar `flutter analyze` si no se fija una versión concreta de Flutter en Sprint 3.
3. **Alineación futura de versiones:** `sonar.projectVersion`, `package.json` y `pubspec.yaml` quedan alineados en `0.1.0` (`+1` de build en Flutter); futuros incrementos de versión deberán definirse mediante política explícita y tags Git en Sprint 3.

---

## 15. Recomendación para publicación y Dictamen Final

### Dictamen Final (Sección 14)

**A. Cobertura real mejorada y verificada.**

- **SHA base de `main`:** `1a2850df9e1155e9d290312bc0b01ca7318b0ede`
- **Rama y worktree listos (sin publicar):** `fix/sonar-main-coverage` en `wt-fix-sonar-main-coverage`
- **Rutas de reportes verificados localmente:**
  - `wt-fix-sonar-main-coverage/coverage/jest/lcov.info` (`80.40 %` líneas, `86.33 %` ramas)
  - `wt-fix-sonar-main-coverage/coverage/jest-tools/coverage-summary.json` (`93.2 %` líneas / `88.0 %` ramas en `scripts/sprint02/normalize-dart-lcov.js`)
  - `wt-fix-sonar-main-coverage/coverage/dart/lcov.info` (`42.94 %` líneas en `12` archivos)
  - `wt-fix-sonar-main-coverage/coverage/python/coverage.xml` (`74.35 %` líneas, `66.90 %` ramas en `4` archivos)

### Recomendación para la siguiente fase (previa autorización expresa)

1. Revisar el diff completo del worktree aislado `wt-fix-sonar-main-coverage`, autorizar un commit limpio (o dos commits atómicos: pruebas/cobertura y CI/SonarCloud), publicar `fix/sonar-main-coverage` en `github` y abrir PR en Draft hacia `main`.
2. Verificar en GitHub Actions que los jobs `verify`, `compose`, `jest`, `laboratory`, `flutter`, `python` y `sonar` aprueben en el PR (donde el único código nuevo JS, `scripts/sprint02/normalize-dart-lcov.js`, ya cuenta con `93.2 %` de cobertura) y posteriormente tras la fusión en `main`, confirmando en SonarCloud el nuevo nivel real de cobertura global (`~77.6 % – 79.2 %`) y el paso del Quality Gate en `main`.
