# SPRINT 2 · FASE 21 — Diagnóstico de SonarCloud en `main` (Solo Lectura)

- **Proyecto:** TRAZA — Trazabilidad Agrícola (`carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`)
- **Fecha de diagnóstico:** 2026-12-07
- **Alcance:** Investigación estrictamente de solo lectura. No se modificó ningún archivo versionado, workflow, propiedad de Sonar, umbral del Quality Gate, commit, rama, PR ni contenedor local.
- **Ubicación del informe:** `docs/07-sprint03/FASE_21_DIAGNOSTICO_SONARCLOUD_MAIN.md` (local, sin staging ni commit).

---

## 1. Resumen ejecutivo

Tras la fusión del PR #15 en `main` (`1a2850df9e1155e9d290312bc0b01ca7318b0ede`), los cuatro jobs funcionales de GitHub Actions (`verify`, `compose`, `jest`, `laboratory`) finalizaron en **`success`** en Run `47800030323`, pero el job `sonar` (Check Run `146575184218`) falló el Quality Gate únicamente por **`New Code Coverage = 69.4 %`** (umbral `>= 80 %`), mientras que el análisis previo del PR #15 (`402ae505`, Check Run `146557504353`) había aprobado con **`85.1 %`**.

**Conclusión demostrada con evidencia cuantitativa exacta:**
1. **No hubo error de importación LCOV ni desalineación de rutas.** La cobertura global de todo el repositorio en ambos análisis es **idéntica bit a bit**: `69.8 %` (`15,266` líneas a cubrir, `4,894` sin cubrir, `1,875` condiciones, `275` sin cubrir), y los tres artefactos de cobertura (`jest-coverage`, `jest-tools-coverage`, `lab-coverage`) tienen tamaños equivalentes.
2. **Las otras 5 condiciones del Quality Gate en `main` APROBARON todas:** Security Rating **`A`** (`1`), Reliability Rating **`A`** (`1`), Maintainability Rating **`A`** (`1`), Duplicated Lines **`0.2 %`** (`<= 3 %`), Security Hotspots Reviewed **`100.0 %`** (`0` hotspots).
3. **La causa raíz demostrada es la diferencia entre la definición de *New Code* del PR y la de la rama `main` (Categorías A y D, amplificada por Categoría C en código histórico de PR #3–#14):**
   - El **PR #15** evaluó exclusivamente su diff frente a `main` (`a6227a1..402ae50`): **`44` archivos**, **`5,873` ítems** (`5,063` líneas + `810` condiciones) -> `4,996 / 5,873 = 85.07 %` (**`85.1 %`**, `PASSED`).
   - La rama **`main`** usa la *New Code Definition* **`mode = previous_version`** anclada a **`2026-11-14T14:39:43+0000`** (`rev = 94d3eab1`), porque `sonar-project.properties` no establece `sonar.projectVersion` (`events = VERSION:not provided`) y nunca existió un corte de versión posterior.
   - Por ello, `main` clasificó como *"código nuevo"* **127 commits acumulados (PR #3 hasta PR #15)** = **`129` archivos** y **`15,428` ítems** (`13,786` líneas + `1,642` condiciones — el **90.3 % de todo el repositorio**), arrastrando código histórico sin cobertura LCOV suficiente (Dart `clients/android_b/lib/*`, Python/JS `scripts/backup/*`, scripts de demo/compose y componentes React de Sprint 1) y bajando `new_coverage` al promedio histórico del repositorio (`10,706 / 15,428 = 69.39 %` -> **`69.4 %`**).

---

## 2. Estado del PR #15 y del merge commit en `main`

Verificado vía API REST de GitHub (solo lectura):

- **PR #15:** `state: closed`, `merged: true`, `merged_at: 2026-12-07T10:25:36Z`, `head.sha: 402ae50533b8d40f31a10221f9af29ba2ece07f6`, `merge_commit_sha: 1a2850df9e1155e9d290312bc0b01ca7318b0ede`.
- **Merge commit `1a2850df9e1155e9d290312bc0b01ca7318b0ede`:**
  - Padres: `a6227a1` (`main` previo, merge de PR #14) y `402ae50` (cabeza de PR #15).
  - Mensaje: `Merge pull request #15 from carlosgaraundo27-svg/chore/preparacion-sprint02 — Cierra Sprint 2 de TRAZA con validaciones CI y Quality Gate de SonarCloud aprobados.`
- **Run GitHub Actions `47800030323` sobre `1a2850df`:**
  - `verify` (`146563393244`): `completed / success`
  - `compose` (`146563393738`): `completed / success`
  - `jest` (`146563393768`): `completed / success`
  - `laboratory / laboratory` (`146563393777`): `completed / success`
  - `sonar` (`146574275791`): `completed / failure` (falló en el paso 7: `Import LCOV and evaluate existing Sonar gate`, mientras que el paso 8 `Sonar analysis task identity` completó en `success`, confirmando que el análisis subió correctamente y falló exclusivamente por `-Dsonar.qualitygate.wait=true`).

---

## 3. Comparación exacta PR #15 vs `main`

Datos recuperados directamente de la API de SonarCloud (`qualitygates/project_status`, `measures/component` y `measures/component_tree`):

### 3.1 Condiciones del Quality Gate

| Condición Quality Gate | PR #15 (`402ae505`, Check `146557504353`) | `main` (`1a2850df`, Check `146575184218`) | Umbral |
|---|---:|---:|---:|
| **Estado Quality Gate** | **OK (PASSED)** | **ERROR (FAILED)** | `OK` |
| `new_coverage` | **85.1 %** (`85.07 %`) — OK | **69.4 %** (`69.39 %`) — **ERROR** | `>= 80 %` |
| `new_security_rating` | **A** (`1`) — OK | **A** (`1`) — OK | `A` (`1`) |
| `new_reliability_rating` | **A** (`1`) — OK | **A** (`1`) — OK | `A` (`1`) |
| `new_maintainability_rating` | **A** (`1`) — OK | **A** (`1`) — OK | `A` (`1`) |
| `new_duplicated_lines_density` | **0.5 %** — OK | **0.2 %** — OK | `<= 3 %` |
| `new_security_hotspots_reviewed` | **100.0 %** (`0` hotspots) — OK | **100.0 %** (`0` hotspots) — OK | `100 %` |

### 3.2 Cobertura global vs cobertura en código nuevo

| Métrica | PR #15 (`402ae505`) | `main` (`1a2850df`) | Diferencia (`main - PR`) |
|---|---:|---:|---:|
| **Global `coverage`** | **69.8 %** | **69.8 %** | **0.0 pp** |
| Global `lines_to_cover` / `uncovered_lines` | `15,266` / `4,894` | `15,266` / `4,894` | `0` / `0` |
| Global `conditions_to_cover` / `uncovered_conditions` | `1,875` / `275` | `1,875` / `275` | `0` / `0` |
| Archivos en árbol / con código nuevo > 0 | `52` / **`44`** | `174` / **`129`** | `+122` / **`+85` archivos** |
| `new_lines_to_cover` | `5,063` | **`13,786`** | **`+8,723` líneas (+172.3 %)** |
| `new_uncovered_lines` | `758` | **`4,483`** | **`+3,725` líneas** |
| `new_line_coverage` | `85.03 %` | `67.48 %` | `-17.55 pp` |
| `new_conditions_to_cover` | `810` | **`1,642`** | **`+832` condiciones** |
| `new_uncovered_conditions` | `119` | **`239`** | **`+120` condiciones** |
| `new_branch_coverage` | `85.31 %` | `85.44 %` | `+0.13 pp` |
| **Total ítems nuevos (`lines + conds`)** | **`5,873`** | **`15,428`** | **`+9,555` ítems (+162.7 %)** |
| **Total cubiertos nuevos** | **`4,996`** | **`10,706`** | `+5,710` ítems |
| **`new_coverage`** | **`85.07 %` (`85.1 %`)** | **`69.39 %` (`69.4 %`)** | **`-15.68 pp`** |

---

## 4. Definición de *New Code* encontrada en SonarCloud

Consultado vía `api/qualitygates/project_status?branch=main`, `api/project_branches/list` y `api/project_analyses/search?branch=main`:

- **Periodo activo de `main`:**
  - `mode`: **`previous_version`**
  - `parameter`: *(vacío)*
  - `date`: **`2026-11-14T14:39:43+0000`**
- **Historial completo de análisis en la rama `main`:**
  1. `2026-11-14T14:39:43Z` · `rev = 94d3eab1a92856334b4a371d65718ba130088f4c` · `events = (ninguno)` — **punto de inicio del periodo `previous_version`**.
  2. `2026-11-15T20:16:57Z` · `rev = 829f79e976967097554543c51855135e0e1c193b` (PR #3 `feat/acopio`) · `events = QUALITY_GATE:Red`.
  3. `2026-12-07T10:45:12Z` · `rev = 1a2850df9e1155e9d290312bc0b01ca7318b0ede` (PR #15) · `events = VERSION:not provided, QUALITY_GATE:Red (was Green), ...`.
- **Merges ocurridos en `main` dentro de ese periodo (`94d3eab1...1a2850df`, 127 commits / 300 archivos):**
  - PR #3 (`829f79e`, acopio), PR #4 (`b664fee`, calidad), PR #5 (`d7da0d6`, QR/Redis), PR #6 (`47d827c`, fiabilidad), PR #7 (`c8676b6`, inventario/despachos), PR #8 (`6f0294d`, servidor offline A y verificación de respaldo), PR #10 (`18d57e9`, CI/Markdown), PR #12 (`320e8bc`, Docker sin PATH), PR #11 (`e305239`, ROP-01), PR #13 (`0ed299f`, sesión Android B + SQLite), PR #14 (`a6227a1`, captura offline/outbox/sync) y PR #15 (`1a2850d`, cierre Sprint 2).
- **Diferencia fundamental PR vs `main`:**
  - En un **Pull Request**, SonarCloud siempre define *New Code* como el **diff frente a la rama destino (`main` en `a6227a1`)**, independientemente de `previous_version`.
  - En la **rama `main`**, `previous_version` acumula **todos los cambios desde el último evento de versión** (`2026-11-14`), que en este proyecto nunca se actualizó porque `sonar-project.properties` no declara `sonar.projectVersion` ni se definió un *baseline* explícito.

---

## 5. Revisión de artefactos LCOV y configuración Sonar

### 5.1 Artefactos generados por GitHub Actions (PR #15 vs `main`)

| Artefacto | PR #15 (Run `47794749610`, SHA `402ae505`) | `main` (Run `47800030323`, SHA `1a2850df`) | Observación |
|---|---:|---:|---|
| `jest-coverage-<sha>` | `533,943` bytes | `533,897` bytes | Equivalentes (diferencia de 46 B por SHA/metadatos) |
| `jest-tools-coverage-<sha>` | `15,210` bytes | `15,169` bytes | Equivalentes |
| `lab-coverage-<sha>` | `21,274` bytes | `21,245` bytes | Equivalentes |
| `sonar-task-<sha>` | `325` bytes | `319` bytes | Tarea de análisis registrada correctamente en ambos |

### 5.2 Auditoría de `sonar-project.properties` en `1a2850df` (sin modificar)

```properties
sonar.projectKey=carlosgaraundo27-svg_Trazabilidad-Agricola-Arquitectura
sonar.organization=carlosgaraundo27-svg
sonar.sources=.
sonar.tests=.
sonar.test.inclusions=tests/**,clients/android_b/test/**,clients/android_b/integration_test/**
sonar.javascript.lcov.reportPaths=coverage/jest/lcov.info,coverage/jest-tools/lcov.info,coverage/lab/lcov.info
```

- **No existen** `sonar.coverage.exclusions`, `sonar.exclusions` ni `sonar.projectVersion`.
- `sonar.sources=.` incluye todos los lenguajes detectados por SonarCloud: JavaScript/JSX (`server/`, `web/`, `scripts/`), Dart (`clients/android_b/lib/`) y Python (`scripts/backup/*.py`).
- Los informes LCOV importados cubren únicamente JavaScript/JSX (`sonar.javascript.lcov.reportPaths`). **No existe** importación de cobertura para Dart (`sonar.dart.lcov.reportPaths` / `flutter test --coverage`) ni para Python (`sonar.python.coverage.reportPaths` sobre `tests/backup/`).
- La correspondencia de rutas `SF:` de JavaScript/JSX entre `coverage/jest/lcov.info` y SonarCloud quedó confirmada: en `main`, `web/components/` registra `97.0 %`, `web/displayFormat.js` `98.9 %`, `web/api.js` `100.0 %`, `web/measurements/` `92.7 %` y `scripts/sprint02/` `86.7 %` — valores idénticos a los del PR #15.

---

## 6. Archivos responsables del descenso de cobertura (`85.1 % -> 69.4 %`)

El descenso de `-15.68 pp` se explica al 100 % por los **`+9,555` ítems históricos (pre-PR #15)** incorporados al periodo *New Code* de `main`:

### 6.1 Reconciliación aritmética exacta

| Segmento | Ítems cubiertos / totales | Ítems sin cubrir | Cobertura |
|---|---:|---:|---:|
| Código nuevo propio del **PR #15** (`44` archivos) | `4,996 / 5,873` | `877` | **85.07 %** |
| **`85` archivos exclusivos de `main`** (PR #3–#14, fuera de PR #15) | `4,372 / 7,386` | `3,014` | **59.19 %** |
| **Líneas pre-PR #15 en `21` archivos compartidos** | `1,338 / 2,169` | `831` | **61.69 %** |
| **Total exacto en `main` (`129` archivos)** | **`10,706 / 15,428`** | **`4,722`** | **`69.39 %` (`69.4 %`)** |

### 6.2 Desglose por directorio en `main` vs PR #15 (ordenado por ítems sin cubrir en `main`)

| Directorio / archivo | Archivos (`main`) | `main` (cubiertos / total · uncov · %) | PR #15 (cubiertos / total · uncov · %) |
|---|---:|---|---|
| `clients/android_b` (Dart, sin LCOV Dart) | `14` | `0 / 762` · uncov `762` · `0.0 %` | `0 / 19` · uncov `19` · `0.0 %` |
| `web/logistics` | `6` | `640 / 1,273` · uncov `633` · `50.3 %` | `323 / 382` · uncov `59` · `84.6 %` |
| `scripts/backup` (Python + JS, sin LCOV Py/JS) | `6` | `0 / 579` · uncov `579` · `0.0 %` | `0 / 0` · uncov `0` · N/A |
| `web/quality` | `9` | `705 / 1,165` · uncov `460` · `60.5 %` | `301 / 352` · uncov `51` · `85.5 %` |
| `server/modules` (PR #3–#14) | `29` | `2,843 / 3,211` · uncov `368` · `88.5 %` | `0 / 0` · uncov `0` · N/A |
| `web/publication` | `4` | `499 / 814` · uncov `315` · `61.3 %` | `310 / 379` · uncov `69` · `81.8 %` |
| `web/main.jsx` | `1` | `382 / 655` · uncov `273` · `58.3 %` | `373 / 631` · uncov `258` · `59.1 %` |
| `scripts/sprint02` | `13` | `1,642 / 1,894` · uncov `252` · `86.7 %` | `1,642 / 1,894` · uncov `252` · `86.7 %` |
| `web/intake` | `6` | `666 / 891` · uncov `225` · `74.7 %` | `263 / 328` · uncov `65` · `80.2 %` |
| `scripts/demo-logistics.js` | `1` | `0 / 140` · uncov `140` · `0.0 %` | `0 / 0` · uncov `0` · N/A |
| `web/reports` | `4` | `244 / 357` · uncov `113` · `68.3 %` | `12 / 24` · uncov `12` · `50.0 %` |
| `scripts/test-compose.js` | `1` | `0 / 102` · uncov `102` · `0.0 %` | `0 / 0` · uncov `0` · N/A |
| `server/{logistics,intake,publication,quality,harvest-sync}-http.js` | `5` | `247 / 478` · uncov `231` · `51.7 %` | `0 / 0` · uncov `0` · N/A |

### 6.3 Top 15 archivos exclusivos de `main` (PR #3–#14) con mayor impacto en ítems sin cubrir

1. `scripts/backup/restore_docker.py` — `239 / 239` sin cubrir (`0.0 %`, Python sin reporte de cobertura importado)
2. `web/logistics/ShipmentDetail.jsx` — `209 / 223` sin cubrir (`6.3 %`, Sprint 1 / PR #7)
3. `scripts/backup/probe-check.js` — `145 / 145` sin cubrir (`0.0 %`, PR #8)
4. `web/logistics/useLogistics.js` — `143 / 195` sin cubrir (`26.7 %`, PR #7)
5. `scripts/demo-logistics.js` — `140 / 140` sin cubrir (`0.0 %`, script de demostración)
6. `clients/android_b/lib/capture_controller.dart` — `122 / 122` sin cubrir (`0.0 %`, PR #14, sin LCOV Dart)
7. `web/publication/PublicationEditor.jsx` — `118 / 216` sin cubrir (`45.4 %`, PR #5)
8. `server/modules/logistics/application.js` — `103 / 489` sin cubrir (`78.9 %`, PR #7)
9. `scripts/test-compose.js` — `102 / 102` sin cubrir (`0.0 %`, ejecutado en job `compose`, no en `jest`)
10. `web/logistics/TransportForm.jsx` — `96 / 99` sin cubrir (`3.0 %`, PR #7)
11. `server/logistics-http.js` — `84 / 151` sin cubrir (`44.4 %`, PR #7)
12. `scripts/backup/revalidate_report.py` — `84 / 84` sin cubrir (`0.0 %`, PR #8, Python)
13. `clients/android_b/lib/storage.dart` — `81 / 81` sin cubrir (`0.0 %`, PR #13, Dart)
14. `web/quality/EvaluationOutcome.jsx` — `80 / 88` sin cubrir (`9.1 %`, PR #4)
15. `server/modules/intake/application.js` — `77 / 274` sin cubrir (`71.9 %`, PR #3)

---

## 7. Clasificación formal de causa raíz

- **Causa raíz demostrada (primaria): Categoría A + Categoría D**
  - **A.** *Diferencia legítima entre las definiciones de código nuevo de PR y `main`:* PR #15 mide el diff frente a `a6227a1`, mientras que `main` mide `previous_version` desde el primer análisis del `2026-11-14` (`94d3eab1`) por ausencia de versiones previas (`VERSION:not provided`).
  - **D.** *Cobertura calculada sobre un conjunto de archivos distinto:* `129` archivos / `15,428` ítems en `main` frente a `44` archivos / `5,873` ítems en PR #15.
- **Factor contribuyente real: Categoría C**
  - **C.** *Archivos históricos de producción/tooling (PR #3–#14) incorporados al periodo de `main` sin cobertura reportada suficiente:* en especial Dart (`clients/android_b/lib/`, `762` líneas al `0 %` aunque existen `40/40` pruebas Flutter que podrían generar `coverage/lcov.info`), Python (`scripts/backup/*.py`, `323` líneas al `0 %` aunque `unittest` corre en `verify` sin exportar cobertura) y componentes React/HTTP anteriores al PR #15.
- **Causas descartadas con evidencia concluyente:**
  - **B (desalineación LCOV)** y **E (error de importación/configuración LCOV en `main`)**: descartadas porque la cobertura global es exactamente `69.8 %` (`15,266` líneas / `4,894` sin cubrir) en ambos análisis y los tres artefactos LCOV se generaron e importaron correctamente.

---

## 8. Recomendación técnica mínima

Sin debilitar el Quality Gate (`>= 80 %`) ni añadir exclusiones artificiales de código productivo:

1. **Corto plazo — Alinear la disciplina de *New Code* de `main` con los cierres de Sprint (causa A):**
   - Declarar una versión semántica explícita en `sonar-project.properties` (p. ej. `sonar.projectVersion=0.2.0` para el cierre de Sprint 2 y `0.3.0` al abrir Sprint 3) o configurar el periodo de código nuevo de `main` al punto de corte de Sprint 2 / `number_of_days` según la política del equipo. *Nota:* cambiar `sonar.projectVersion` a `0.2.0` en el commit de cierre de Sprint 2 inicia un nuevo periodo *New Code* en `main` a partir de la versión anterior; cualquier código nuevo de Sprint 3 se evaluará limpiamente contra el umbral `>= 80 %`.
2. **Mejora estructural de cobertura real (causa C, sin exclusiones):**
   - **Opción 1 (mayor retorno real sin deuda):** si se desea que incluso el acumulado histórico desde `2026-11-14` alcance `>= 80 %` en `main` sin reiniciar versión, se requieren **`+1,637` ítems cubiertos adicionales** sobre `15,428` (`12,343 / 15,428 = 80.00 %`). Las fuentes reales de pruebas ya existentes o naturales que cubrirían esa brecha son:
     - Importar la cobertura real de **`flutter test --coverage`** (`clients/android_b/coverage/lcov.info` -> cubre gran parte de las `762` líneas Dart con las `40/40` pruebas existentes).
     - Importar la cobertura real de **`tests/backup`** en Python (`coverage.py` -> XML sobre `scripts/backup/*.py`, `323` líneas ya probadas por `python3 -m unittest`).
     - Ampliar `tests/jest/web-components.test.js` a los componentes React de Sprint 1 que aún están bajo `50 %` (`ShipmentDetail.jsx`, `useLogistics.js`, `PublicationEditor.jsx`, `TransportForm.jsx`, `EvaluationOutcome.jsx`, `LogisticsHistory.jsx`, `ReceiptTemperatures.jsx`, `Quality.jsx` -> `~1,000` líneas adicionales).
     - Ampliar pruebas HTTP Jest (`server/{logistics,intake,publication,quality}-http.js` -> `~230` líneas).

---

## 9. Plan correctivo propuesto para Fase 22 (sin ejecutar todavía)

Se propone someter a aprobación una de estas dos rutas (o su combinación) para la **Fase 22**:

- **Ruta 1 (Cobertura real integral + versionado limpio — Recomendada):**
  1. Ampliar pruebas reales de componentes React históricos en `tests/jest/web-components.test.js` (`ShipmentDetail`, `PublicationEditor`, `TransportForm`, `EvaluationOutcome`, `LogisticsHistory`, `ReceiptTemperatures`, `WeightFields`, `TemperatureFields`) y de controladores/utilidades en Jest para superar el 80 % real incluso sobre el conjunto ampliado.
  2. (Si se autoriza tocar CI en Sprint 2 o al abrir Sprint 3) Incorporar la exportación de `lcov.info` de `flutter test --coverage` (`sonar.dart.lcov.reportPaths` / `lcov`) y de `tests/backup` Python (`sonar.python.coverage.reportPaths`) para que SonarCloud refleje las pruebas reales que el proyecto ya ejecuta.
  3. Definir explícitamente `sonar.projectVersion` en `sonar-project.properties` para marcar el hito de cierre del Sprint 2 (`0.2.0`) y evitar que futuros Sprints acumulen código de meses anteriores en `previous_version`.
- **Ruta 2 (Mínima sobre `main` sin tocar CI):**
  1. Fijar `sonar.projectVersion` en `sonar-project.properties` y añadir pruebas reales de los componentes React históricos de `web/` en `tests/jest/web-components.test.js` y `tests/jest/web-logic.test.js` para elevar la cobertura global real del repositorio por encima de `78–82 %` y asegurar `New Code Coverage >= 80 %` en `main` tras la fusión.

---

## 10. Evidencias y fuentes inspeccionadas (solo lectura)

- **GitHub API:**
  - PR #15: `https://api.github.com/repos/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pulls/15`
  - Merge commit: `1a2850df9e1155e9d290312bc0b01ca7318b0ede`
  - Check Run PR #15: `146557504353` · Check Run `main`: `146575184218`
  - Workflow Runs y artefactos: `47794749610` (PR #15) y `47800030323` (`main`, Job Sonar `146574275791`)
  - Comparación `94d3eab1a92856334b4a371d65718ba130088f4c...1a2850df9e1155e9d290312bc0b01ca7318b0ede` (`127` commits, `300` archivos)
- **SonarCloud API (`carlosgaraundo27-svg_Trazabilidad-Agricola-Arquitectura`):**
  - `api/qualitygates/project_status` (`branch=main` y `pullRequest=15`)
  - `api/measures/component` (`branch=main` y `pullRequest=15`)
  - `api/measures/component_tree` (`branch=main` [`174` archivos] y `pullRequest=15` [`52` archivos])
  - `api/project_branches/list` y `api/project_analyses/search?branch=main`
- **Configuración del repositorio inspeccionada en `1a2850df`:**
  - `sonar-project.properties` (6 líneas; sin exclusiones ni `sonar.projectVersion`)
  - `.github/workflows/ci.yml` (en `HEAD` del cierre de Sprint 2)
  - `jest.config.js` y `coverage/jest/lcov.info`
