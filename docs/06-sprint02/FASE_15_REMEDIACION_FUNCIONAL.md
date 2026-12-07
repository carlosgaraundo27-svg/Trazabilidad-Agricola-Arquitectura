# SPRINT 2 · FASE 15 — Remediación Funcional Integral y Estabilización

- **Proyecto:** TRAZA / agrícola (`carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`)
- **Fecha:** 2026-12-06
- **Rama local activa:** `chore/preparacion-sprint02`
- **HEAD local (sin reescritura):** `478a05106f747d035e1a7dae6496d1fb0c8c0689`
- **Área de staging:** vacía (`0` archivos en índice)
- **Contenedores existentes (`repo-inventario-{app,db,redis}-1`):** intactos y `healthy`; todas las pruebas con BD se ejecutaron en contenedores efímeros aislados ya eliminados.

---

## 1. Resumen ejecutivo

Se resolvieron integralmente los **3 defectos funcionales Altos (H-01 a H-03)** y los **6 defectos funcionales Medios (M-01 a M-06)** identificados en la [Fase 14](FASE_14_AUDITORIA_FINAL_CIERRE.md), se añadieron **9 pruebas unitarias dedicadas** (`tests/unit/web-remediation.test.js`), se diagnosticó y ejecutó con éxito la **suite completa de Jest (`9/9` suites, `100/100` pruebas, `exit 0`)** sin debilitar la guarda fail-closed de `http-security.test.js`, se re-ejecutaron **18/18 pruebas Playwright E2E** sobre el frontend remediado en contenedores efímeros aislados, y se corrigieron las inconsistencias documentales de D11, conteo Flutter (`39/39`), `/health` vs `GET /` SPA y métricas secundarias sin artefacto JSON dedicado.

Todos los artefactos exclusivos de Sprint 3 (incluyendo `.github/workflows/android-release-validation.yml`, `cd-release.yml`, `compose.prod.yaml`, `deploy/`, `.env.prod.example`, hardening backend y `docs/07-sprint03/`) y los 4 scripts locales de Windows permanecen estrictamente excluidos del alcance del PR #15.

---

## 2. Resolución de los 3 defectos altos (H-01 a H-03)

| ID | Archivo(s) | Causa raíz confirmada | Corrección aplicada | Pruebas añadidas (`web-remediation.test.js`) |
|---|---|---|---|---|
| **H-01** | `web/main.jsx`, `web/sessionState.js` *(nuevo)*, `web/api.js` | `logout()` solo limpiaba el estado local si `POST /api/v1/auth/logout` devolvía 2xx; ante sesión expirada (`401`) o error de red dejaba al usuario atrapado en el workspace. Además `web/api.js` lanzaba `SyntaxError` crudo en respuestas no-JSON. | Se creó `performLogout()` en `web/sessionState.js` con bloque `finally { clearLocalSession(); }`: siempre borra `csrfToken`, `session`, `centers` y errores previos ante `200/204`, `401` (sin alerta bloqueante) o fallo de red (aviso informativo sin exponer tokens/credenciales). Se añadió `loggingOut` anti-doble clic en `App` y parseo JSON seguro en `web/api.js`. | Logout `200`, logout `401`, logout con fallo de red (verificando no exposición de secretos) y verificación de limpieza del estado local. |
| **H-02** | `web/measurements/ObservationFields.jsx`, `web/measurements/dateValidation.js` *(nuevo)*, `web/main.jsx`, `web/reports/useShipmentReport.js` | `TimeField` (`ObservationFields.jsx:38`), `Harvest.submit` (`main.jsx:541`) y `useShipmentReport.apply` (`useShipmentReport.js:59-60`) invocaban `new Date(...).toISOString()` sin validar entradas parciales, fechas inexistentes (`2026-02-30`) ni años fuera de rango, provocando `RangeError` no capturado. | Se creó `web/measurements/dateValidation.js` (`formatLimaLocalDateTime`, `parseLimaDateTimeInput`, `parseDateTimeToIso`) que valida formato estricto, existencia real en calendario y rango `2000-2100` antes de convertir a ISO. `TimeField` conserva el borrador del usuario, muestra alerta entendible (`role="alert"`) y nunca rompe la vista; `Harvest` y `useShipmentReport` validan antes de consultar/enviar. | Fecha válida Lima/UTC, campo vacío, `null`/`undefined`, fechas inválidas (`2026-02-30`, `2026-13-01`, texto), fechas fuera de rango (`1999`, `2101`, `1800`, `2250`). |
| **H-03** | `web/quality/CaptureForm.jsx`, `web/quality/DryDiscardFields.jsx`, `web/quality/captureHelpers.js` *(nuevo)* | Una vez abiertas las secciones opcionales `sample`, `dryMatter` o `discard`, la UI no ofrecía botón para retirarlas a `null`, bloqueando el guardado parcial del borrador. | Se creó `web/quality/captureHelpers.js` (`removeOptionalSection`, `setOptionalSection`, `parseCountInput`, `normalizeCapturePayload`). Se añadieron botones `"Quitar muestra"`, `"Quitar materia seca"` y `"Quitar conteos"` que fijan explícitamente `null` en la carga útil enviada a `PUT /api/v1/quality/evaluations/:id`, preservando `"0"` en `dryMatter` y `0` en `discardedCount` como valores válidos distintos de `null`. Sin cambios en el contrato backend (`updateQualityInput` ya acepta `.nullable()`). | Agregar, modificar, retirar (`null`) y volver a registrar las 3 secciones; diferenciación explícita `""`/`null` vs `"0"`/`0`; validación directa contra `updateQualityInput.parse(...)` del backend. |

---

## 3. Resolución de los 6 defectos medios (M-01 a M-06)

| ID | Módulo / Archivo(s) | Causa raíz confirmada | Corrección / Justificación de contrato | Pruebas añadidas |
|---|---|---|---|---|
| **M-01** | `web/components/Dashboard.jsx`, `web/components/dashboardMetrics.js` *(nuevo)* | Cuatro consultas usaban `&offset=0` (truncando a 100 registros/centro), `Promise.all` descartaba todo el Dashboard si fallaba un módulo, y los anchos de segmentos no estaban acotados defensivamente. | Se cambió a `listAll(...)` en Calidad, Inventario, Despachos y Publicación; se implementó `executeDashboardTasks()` con `Promise.allSettled` (las secciones exitosas muestran sus KPIs reales, las fallidas quedan en `null` sin fabricar ceros y se informan explícitamente en `role="alert"`); y `computeBreakdownSegments()` acota cada segmento y la suma total a `[0, 100]`. | Porcentajes `<= 100%` (incluyendo suma > total, negativos y `total=0`) y tolerancia a fallos parciales con reporte de error real. |
| **M-02** | `web/logistics/Logistics.jsx`, `web/logistics/InventoryPanel.jsx` | El placeholder de Existencias prometía buscar por `"referencia"` y `matchesSearch` leía `e.reference`, pero el contrato `GET /api/v1/inventory` (`StockEntrySummary`) no incluye `reference` (solo existe en `StockEntryDetail` de `GET /api/v1/inventory/entries/:id`). | **Coherente con el contrato existente sin alterar OpenAPI/backend:** se eliminó `e.reference` de la búsqueda del listado y se actualizó el placeholder a `"Buscar por código de lote, ID de existencia o disposición…"`. Adicionalmente, `InventoryDetail` ahora muestra `item.reference`, `item.evidenceRef` y `item.releaseReason` cuando se consulta el detalle de la entrada donde el contrato sí los provee. | Validado en `npm run build` y `tests/e2e/logistics.spec.js` (`3/3` E2E en verde). |
| **M-03** | `web/main.jsx`, `web/components/FilterBar.jsx` | Límite arbitrario `producers.slice(0, 8)` en el filtro de `Admin` (`web/main.jsx:410`), ocultando del selector a partir del 9.º productor pese a que `listAll("/producers")` devolvía todos los productores autorizados. | Se eliminó `.slice(0, 8)` para listar **todos** los productores en el `<select>` del `FilterBar` manteniendo intactos los permisos RBAC del servidor; las pills rápidas se renderizan automáticamente solo cuando `statusOptions.length <= 12` para evitar saturación visual sin perder ninguna opción del `<select>`. | Filtrado completo sobre 15 productores en `web-remediation.test.js` + `first-journey.spec.js`. |
| **M-04** | `web/intake/Intake.jsx`, `web/intake/intakeIntent.js` *(nuevo)* | `intent.current` nunca se limpiaba tras un `POST` exitoso, un fallo en el refresco `read(centerId)` devolvía `false` impidiendo resetear `ReceiptForm`, no había guardia secuencial contra respuestas obsoletas al cambiar rápido de centro, y `ReceiptList`/`Lots` conservaban filtros de otro centro. | Se crearon `createIntentTracker()` (reutiliza clave en reintentos, nueva clave en cambio de firma, `reset()` inmediato tras éxito del `POST` y al cambiar de centro) y `createLatestRequestGuard()` (descarta respuestas asíncronas obsoletas); se separó el error de refresco post-POST para resetear el formulario al confirmar creación, y se añadió `key={centerId}` en `ReceiptList` y `Lots`. | Reutilización/cambio/limpieza de `Idempotency-Key` y descarte de respuestas obsoletas en cambios rápidos de centro (`web-remediation.test.js`) + `intake.spec.js` (`6/6` E2E). |
| **M-05** | `web/reports/ReportTable.jsx`, `web/style.css` | `ReportTable.jsx:42` mostraba `item.centerName` en crudo (inconsistente con `ReportFilters.jsx:23` que usa `formatCenterName`), y las etiquetas `"Despacho"`/`"Lote"` quedaban pegadas a los UUIDs en `<th>`. | Se aplicó `formatCenterName(item.centerName)` (preservando nombres reales no demostrativos intactos) y se estructuró `.report-id-cell` / `.report-id-pair` / `.report-id-label` en flex vertical con espaciado claro manteniendo intactos los dos elementos `<code>` esperados por E2E. | `formatCenterName` con centros demo, nombres reales, espacios y nulos (`web-remediation.test.js`) + `reports.spec.js` E2E. |
| **M-06** | `web/publication/PublicationAdmin.jsx`, `web/publication/publicationPagination.js` *(nuevo)* | Los botones de paginación no verificaban `!!pending` ni `loadingList`, faltaba guardia `inFlight` contra doble envío en `load`/`execute`, un `pending` persistente bloqueaba la pantalla sin salida, faltaba `encodeURIComponent(centerId)` y no se limpiaban filtros al cambiar de centro. | Se creó `computePublicationPagination()` bloqueando `canPrev`/`canNext` cuando `busy || loading || Boolean(pending)`; se añadió `inFlight` ref, estado `loadingList`, botón de recuperación `"Descartar reintento y consultar estado"`, `encodeURIComponent(centerId)`, reset de filtros al cambiar centro y `type="button"` en todos los botones. | Bloqueo de paginación bajo `pending`/`busy`/`loading` y cálculo de páginas/límites (`web-remediation.test.js`) + `publication.spec.js` E2E. |

---

## 4. Diagnóstico definitivo de los 17 fallos previos de Jest

- **Suite afectada:** exclusivamente `tests/jest/http-security.test.js` (`17` pruebas: `SEC-01` a `SEC-07`, validaciones HTTP 400/413/422/404, endpoint público, 500/503 y `/health`). Las otras 8 suites (`83` pruebas) ya pasaban en PGlite en memoria.
- **Causa exacta verificada (`tests/jest/http-security.test.js:27-40`):** la suite incorpora una guarda *fail-closed* deliberada que exige `GITHUB_ACTIONS=true` y `JEST_HTTP_DATABASE_URL` apuntando estrictamente a `postgres://...@127.0.0.1:55442/jest_http` (en CI la prepara `scripts/sprint02/prepare-jest-database.js`). **No había ningún defecto de código ni de seguridad; era exclusivamente un requisito de aislamiento de entorno.**
- **Resolución reproducible sin modificar la guarda ni tocar BD/contenedores existentes:** se levantó un contenedor efímero aislado `postgres:18` (`traza-fase15-jest-pg`, `--rm`, puerto `127.0.0.1:55442`, contraseña aleatoria efímera solo en memoria, bases `jest_business` y `jest_http`), se ejecutó `npm.cmd run test:jest` con `GITHUB_ACTIONS=true` y las URLs efímeras, y se eliminó el contenedor en el bloque `finally`.
- **Resultado real observado:** **`Test Suites: 9 passed, 9 total` · `Tests: 100 passed, 100 total` (`6.567 s`, `exit 0`)**.

---

## 5. Resultados completos de validaciones ejecutadas (Fase 15)

| Validación | Comando / entorno | Exit code | Resultado real |
|---|---|---|---|
| Chequeo estático, OpenAPI y enlaces | `npm.cmd run check` | **`0`** | `Sintaxis de módulos, límites de imports, OpenAPI y enlaces locales: OK` |
| Build producción frontend | `npm.cmd run build` | **`0`** | Vite `8.3.8`: `55 modules transformed` en `181 ms` |
| Pruebas unitarias Node (`node:test`) | `npm.cmd test` | **`0`** | **`77/77` aprobadas** (`69/69` de Sprint 2 [60 base + 9 nuevas de Fase 15] + `8/8` de Sprint 3 en disco) |
| Contrato OpenAPI | `node --test tests/unit/openapi-contract.test.js` | **`0`** | **`8/8` aprobadas** (`implementados=49`, `documentadas=48`) |
| Suite completa Jest (PG 18 efímero aislado) | `npm.cmd run test:jest` (`127.0.0.1:55442/jest_business` + `/jest_http`, guarda intacta) | **`0`** | **`9/9` suites · `100/100` pruebas aprobadas** (`6,57 s`) |
| Suite completa Playwright E2E (efímero aislado) | `node node_modules/@playwright/test/cli.js test` (`traza-fase15-e2e-pg:15434` + `redis:16380`, `E2E_PORT=3011`, Chrome) | **`0`** | **`18/18` pruebas aprobadas** (`41,5 s`) sobre el frontend remediado |
| Análisis estático Flutter | `flutter.bat analyze lib test` | **`0`** | `No issues found!` |
| Suite unitaria y widgets Flutter | `flutter.bat test` | **`0`** | **`39/39` aprobadas** |
| Formato Prettier (candidatos Sprint 2) | `npx.cmd prettier --check --end-of-line auto web tests/e2e/{first-journey,intake,quality}.spec.js tests/unit/web-remediation.test.js tests/k6/qr-performance.js` | **`0`** | `All matched files use Prettier code style!` |
| Integridad de diffs | `git diff --check` | **`0`** | Sin errores de whitespace ni marcadores de conflicto |
| Integridad de contenedores originales | `docker ps` | **`0`** | Únicamente `repo-inventario-{app,db,redis}-1` activos y `healthy` |

---

## 6. Consistencia documental aplicada (8 documentos de Sprint 2)

1. **Contradicciones internas sobre D11 (24 h físicas) resueltas en los 6 documentos** ([README.md](README.md), [arquitectura-implementada.md](arquitectura-implementada.md), [matriz-cumplimiento.md](matriz-cumplimiento.md), [trazabilidad-sdd.md](trazabilidad-sdd.md), [validacion-atributos.md](validacion-atributos.md), [evidence/README.md](evidence/README.md)) más [guia-demostracion.md](guia-demostracion.md): se preservó la atribución histórica de `02ca31b` aclarando explícitamente que **D11 (24 h) fue aprobado posteriormente con `33,01 h`** en [d11-android-24h.json](evidence/d11-android-24h.json), mientras D12 (energía) y lote Android 50 permanecen pendientes.
2. **Conteo Flutter actualizado de `24/24` a `39/39`** conservando trazabilidad (`24/24` el 05/12 + `15` pruebas de seguridad Release en Fases 10 y 12) en `matriz-cumplimiento.md`, `validacion-atributos.md`, `evidence/README.md` e `INFORME_SUSTENTACION_DOCENTE_SPRINT_2.md`.
3. **Precisión de `/health` vs `GET /` SPA corregida** en `INFORME_SUSTENTACION_DOCENTE_SPRINT_2.md:66` (`GET /health` está incluido en las 48 operaciones documentadas; la ruta 49 corresponde a `GET /` de la SPA).
4. **4 métricas secundarias sin JSON dedicado tratadas con rigor:** se eliminó la cifra sin respaldo `40,1 s` de `test:integration`, se calificó la revisión responsive `320–1440px` y capturas de Fase 2 como inspección visual de sesión sin archivo dedicado, se diferenció el fallback local de Redis (`redis-cache-benchmark.json`) de la recuperación de caída serializada en CI `5fd294c` (`cache-recovery.json`), y se aclaró que `flutter build apk --debug` no cuenta con JSON dedicado en `evidence/`. Adicionalmente se actualizó `guia-demostracion.md` con `82,66 %` (`5fd294c`) y `-e SUMMARY_OUT=...` en k6.

---

## 7. Archivos modificados y creados en Fase 15 y manifiesto actualizado de PR #15 (`62` entradas)

### 7.1 Archivos añadidos al Grupo 2 en Fase 15 (`+13` archivos sobre los `23` previos → `36` archivos)
- **Modificados (nuevos respecto a Fase 14 — `6`):** `web/api.js`, `web/measurements/ObservationFields.jsx`, `web/quality/CaptureForm.jsx`, `web/quality/DryDiscardFields.jsx`, `web/reports/ReportTable.jsx`, `web/reports/useShipmentReport.js`.
- **Ya en Grupo 2, reforzados en Fase 15 (`7`):** `web/main.jsx`, `web/style.css`, `web/components/Dashboard.jsx`, `web/components/FilterBar.jsx`, `web/intake/Intake.jsx`, `web/logistics/Logistics.jsx`, `web/logistics/InventoryPanel.jsx`, `web/publication/PublicationAdmin.jsx`.
- **Nuevos creados en Fase 15 (`7`):** `web/sessionState.js`, `web/measurements/dateValidation.js`, `web/quality/captureHelpers.js`, `web/components/dashboardMetrics.js`, `web/intake/intakeIntent.js`, `web/publication/publicationPagination.js`, `tests/unit/web-remediation.test.js`.

### 7.2 Manifiesto actualizado de los 4 grupos para PR #15 (sobre `478a051` intacto)
1. **Grupo 1** (`fix(mobile): restringir HTTP local y cleartext a debug y permitir migrations/*.sql`): **`7`** entradas (5 Android/Flutter + `api_origin_test.dart` + solo hunk `+!migrations/*.sql` de `.gitignore`).
2. **Grupo 2** (`feat(ui): finalizar experiencia TRAZA para Sprint 2`): **`36`** archivos (`index.html`, `31` archivos en `web/`, `3` specs E2E y `tests/unit/web-remediation.test.js`).
3. **Grupo 3** (`test(perf): incluir escenario k6 de QR para Sprint 2`): **`1`** archivo (`tests/k6/qr-performance.js`).
4. **Grupo 4** (`docs(sprint02): cerrar entregables y evidencias`): **`18`** archivos (`INFORME_SUSTENTACION_DOCENTE_SPRINT_2.md`, `7` docs en `docs/06-sprint02/`, `8` evidencias sanitizadas de `478a051`, `FASE_14_AUDITORIA_FINAL_CIERRE.md` y `FASE_15_REMEDIACION_FUNCIONAL.md`).
- **Total definitivo PR #15:** **`62` entradas** (`61` archivos íntegros + `1` archivo parcial por hunk: `.gitignore`), **`0` solapamientos**.
- **Excluidos sin cambios:** `33` archivos íntegros + `2` hunks de `.gitignore` de Sprint 3 y `4` scripts locales de Windows.

---

## 8. Riesgos restantes y estado actualizado de Sprint 2

- **Estado de Sprint 2:** **FUNCIONALMENTE ESTABILIZADO Y LISTO PARA CREAR LOS 4 COMMITS Y PUBLICAR EL PR #15 EN DRAFT.** Los 3 defectos Altos, los 6 defectos Medios, el diagnóstico/ejecución `100/100` de Jest, la re-verificación `18/18` de Playwright E2E y la consistencia documental han quedado cerrados y verificados empíricamente.
- **Únicos bloqueos pendientes para declarar Sprint 2 fusionado en `main`:**
  1. **Bloqueo potencial de CI por `cross-spawn 7.0.6` (`npm audit --audit-level=high` en el job `verify`):** mientras la actualización de `package-lock.json` siga reservada a Sprint 3, el paso `npm audit --audit-level=high` en GitHub Actions puede fallar sobre el PR #15 y requerirá decisión explícita para adelantar solo ese parche de lockfile si bloquea el merge.
  2. **Ejecución remota pendiente de GitHub Actions** (`jest`, `laboratory`, `sonar`, `verify`, `compose`) tras publicar la nueva cabeza del PR #15.
- **Riesgos menores no bloqueantes (diferidos a Sprint 3):** validación AOT Release en CI (`.github/workflows/android-release-validation.yml`), defectos UX de prioridad Baja documentados en Fase 14 (jerarquía `<h2>`/`<h1>`, confirmación de retiro QR, `ErrorBoundary` global de React), y deudas académicas ya declaradas (D12 energía, lote Android 50, meseta `100 VU / 10 min`, EQ-03 mensual, EQ-07 ETL/Datamart).
