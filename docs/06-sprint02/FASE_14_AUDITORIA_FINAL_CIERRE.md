# SPRINT 2 · FASE 14 — Auditoría Integral de Cierre y Congelamiento del Alcance

- **Proyecto:** TRAZA / agrícola (`carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`)
- **Fecha de auditoría:** 2026-12-06
- **Rama local activa:** `chore/preparacion-sprint02`
- **HEAD local (sin reescritura):** `478a05106f747d035e1a7dae6496d1fb0c8c0689`
- **Referencia remota PR #15 (Draft, base `main`):** `github/chore/preparacion-sprint02` en `4294450c642f7053f8e6a30c1783b3ea2df87cec` (`0` commits detrás, `1` commit local adelante: `478a051`)
- **Referencia remota `main` (PR #14 fusionado):** `github/main` en `a6227a1d8be6a1d830a666b0b02d51432fe9cee6`
- **Área de staging:** vacía (`0` archivos en índice)

---

## 1. Resumen ejecutivo

Se ejecutó una auditoría integral de solo lectura sobre el cierre del **Sprint 2** —código frontend/API, suites de pruebas ejecutables sin mutar BD, ensayo en vivo k6 de solo lectura, 8 documentos y evidencias, y conciliación Git— con el objetivo de **congelar el alcance del PR #15 en exactamente 4 commits aditivos (47 entradas candidatas)** sobre el commit histórico intacto `478a051`, manteniendo estrictamente separados todos los artefactos de infraestructura, CI/CD, hardening y despliegue reservados al **Sprint 3** (incluido `.github/workflows/android-release-validation.yml`).

- **Integridad de contrato y arquitectura:** `npm run check` (`exit 0`, OpenAPI 3.1 con 40 paths), `npm run build` (`exit 0`, Vite 49 módulos), `openapi-contract.test.js` (`8/8`), `npm test` (`68/68` en disco; `60/60` propios de Sprint 2), `flutter analyze lib test` (`exit 0`), `flutter test` (`39/39`) y k6 `smoke` en vivo contra `localhost:3000` (`30/30` HTTP 200, `p95 = 14,65 ms`, `0` 5xx/429).
- **Integridad documental:** `222/222` enlaces locales válidos en los 8 documentos de Sprint 2, `0` enlaces rotos, `0` enlaces a archivos ignorados por `.gitignore`, `0` referencias a artefactos excluidos de Sprint 3 y ninguna afirmación de capacidad máxima productiva a partir de k6 local.
- **Hallazgos documentados (sin corregir fuera de alcance):** 3 defectos funcionales de severidad Alta en `web/` (bloqueo de logout tras sesión 401 expirada, `RangeError` no capturado en fechas sin `ErrorBoundary`, imposibilidad de quitar `sample`/`dryMatter`/`discard` en borrador de Calidad), 6 defectos funcionales de severidad Media, contradicciones internas menores en 6 documentos respecto a párrafos históricos de D11 (24 h) y desfase `24/24` vs `39/39` en pruebas Flutter tras la remediación móvil, además del posible bloqueo de `npm audit --audit-level=high` en CI por `cross-spawn` (reservado a Sprint 3).
- **Dictamen:** **Sprint 2 queda congelado en 4 grupos (47 entradas) y apto para preparar commits y publicar el PR #15 en estado Draft.** Antes de promover el PR #15 de Draft a merge definitivo en `main`, debe resolverse el bloqueo de CI por `cross-spawn`, ejecutarse CI completo (incluidos Jest `100/100` y Playwright E2E `18/18` en contenedores efímeros) y decidir explícitamente si los 3 defectos funcionales Altos y las contradicciones documentales menores se parchan antes del merge o se aceptan formalmente como deuda conocida para el Sprint 3.

---

## 2. Estado funcional (auditoría real de los 8 flujos web contra la API)

Se inspeccionaron los 19 archivos de `web/` frente a `server/*http.js`, `server/modules/*` y `docs/03-diseno-de-software/openapi.json`. Las **38 rutas HTTP consumidas por `web/` coinciden 1:1** con el backend y con el contrato OpenAPI (sin llamadas a endpoints inexistentes). La protección **CSRF** (`X-CSRF-Token` + cookie `HttpOnly; SameSite=Strict; Path=/api/v1`) y la **prevención XSS** (0 usos de `dangerouslySetInnerHTML`/`innerHTML`/`eval`, renderizado literal en `PublicPage.jsx`) se verificaron conformes.

### 2.1 Resumen por flujo

| Flujo | Estado funcional | Implementación verificada | Parcialidades / limitaciones | Defectos reales detectados (archivo y línea) |
|---|---|---|---|---|
| **1. Workspace y Dashboard** | Operativo con defectos medios | Login/logout/me, RBAC por pestañas (`Workspace.jsx:33-122`), KPIs condicionales (`Dashboard.jsx:40-198`), barras y accesos rápidos. | Pestaña inicial nunca es `"Inicio"` (`Workspace.jsx:14,102,124`); KPIs de Calidad/Inventario/Despachos/Publicación truncados a `offset=0` (100 filas/centro, `Dashboard.jsx:95,132,153,176`). | **Alta (transversal):** `logout()` (`web/main.jsx:853-860`) falla y deja atrapado al usuario si la sesión ya expiró con `401` (`server/http.js:140-162`) y `web/api.js:5-27` no intercepta `401`. **Media:** `Promise.all` (`Dashboard.jsx:196`) colapsa todo el panel si falla un endpoint; sin botón de reintento si falla `/intake/centers` (`Workspace.jsx:25-27`); cambio de pestaña descarta `dirty`/`pending` sin confirmar (`Workspace.jsx:149`). |
| **2. Registro y recepción de cosecha** | Operativo con defectos altos/medios | Admin productores/parcelas (`main.jsx:236-492`), Harvest pre-lotes con `Idempotency-Key` (`main.jsx:498-830`), Acopio recepciones + temperatura original + revisión independiente + confirmación (`web/intake/`). | Sin UI de asignación de parcelas a recolectores (`main.jsx:485-488`); sin tabla de productores sin parcelas; sin UI web de `/api/v1/sync/*` (móvil). | **Alta:** `TimeField` (`ObservationFields.jsx:38`) y `Harvest` (`main.jsx:541`) lanzan `RangeError` sin `ErrorBoundary` ante fechas parciales. **Media:** filtro de productores en `Admin` truncado a 8 (`main.jsx:410`); `Intake.jsx:53-65` no limpia `intent.current` tras éxito y no resetea formulario si falla el refresco post-POST; `ReceiptForm` permite enviar `grossKg <= tareKg` y campos de temperatura sin `required`/`pattern` (422 genérico); estados vacíos visibles durante carga inicial (`busy === true`). |
| **3. Listado y gestión de lotes** | Operativo con defectos medios | Consolidación `POST /api/v1/lots` con `Idempotency-Key` (`Intake.jsx:158-175`), listado `GET /api/v1/lots` con composición y evento (`Lots.jsx:1-119`). | Sin paginación en UI; estado de calidad mostrado es estático por aislamiento (`Lots.jsx:62-68`). | **Media:** filtros de `ReceiptList`/`Lots` no se reinician al cambiar de centro (`Intake.jsx:138,180`); recepciones marcadas ocultas por filtro siguen incluyéndose al consolidar (`ReceiptList.jsx:211-223`); sin validación cliente de compatibilidad de origen antes del POST. |
| **4. Inventario (`A = H + T + E`)** | Operativo con defecto medio | Lectura paginada, admisión en cuarentena, liberación condicionada a Calidad aprobada, saldos exactos `A = H + T + E`, movimientos y reintento seguro `pending` (`InventoryPanel.jsx`, `useLogistics.js`). | Empaque y pallets explícitamente fuera de alcance (`InventoryPanel.jsx:119`, RF-10 parcial); búsqueda solo sobre página actual de 100. | **Media:** búsqueda por `reference` (`Logistics.jsx:78,208`) **nunca encuentra resultados** porque `GET /api/v1/inventory` (`StockEntrySummary`) no devuelve `reference`; `InventoryDetail` omite campos devueltos por el detalle (`reference`, `evidenceRef`, `releaseReason`, `releasedAt`); paginación acoplada con un único `offset` entre 3 colecciones (`Logistics.jsx:324-347`); estado `pending` ante 500 persistente bloquea toda la vista sin opción de descarte (`Logistics.jsx:141-155`). |
| **5. Logística (embarques)** | Operativo con defectos medios/bajos | Ciclo completo `draft`→`reserved`→`in_transit`→`delivered`/`cancelled` con `expectedVersion`, transporte/destino, entrega total y eventos (`ShipmentDetail.jsx`, `TransportForm.jsx`). | Búsqueda/tarjeta de despachos ignora guía, placa, chofer y destino (`Logistics.jsx:96-107,296-317`); historial de correcciones solo lista guía y placa (`LogisticsHistory.jsx:39-55`). | **Media:** botón `"Reservar lote completo"` habilitado aunque el inventario siga en cuarentena (`ShipmentDetail.jsx:66-76`); `departedAt` no se renderiza en detalle; en despachos `cancelled` sin transporte muestra `/` vacíos (`ShipmentDetail.jsx:50-65`); `limaNow()`/`instant()` sin `try/catch` (`ShipmentDetail.jsx:11-13`); etiqueta `"Motivo de corrección"` en primer alta de transporte (`TransportForm.jsx:90-91`). |
| **6. Calidad** | Operativo con defecto alto | Listado paginado, borrador persistente `PUT /evaluations/:id`, temperaturas originales de recepción, cierre manual `POST /closure` (`web/quality/`). | Cierre solo valida `dirty` y `missingReceiptTemperatureIds` en UI (`EvaluationOutcome.jsx:48-55`), delegando completitud al backend (`422 QUALITY_INCOMPLETE`). | **Alta:** una vez añadidos `sample`, `dryMatter` o `discard`, **no existe botón para quitarlos** (`CaptureForm.jsx:45-87`, `DryDiscardFields.jsx:11-89`), bloqueando el guardado si se agregaron por error; crash potencial de `TimeField` (`ObservationFields.jsx:38`). **Media:** sin validación cliente de `exactDecimal`/rangos (422 genérico); descarte `dirty` sin confirmación (`Quality.jsx:188-196`); desincronización de lista al volver o refrescar; `<h2>` en lugar de `<h1>` (`Quality.jsx:106`) y botones sin `type="button"`. |
| **7. Publicación y consulta pública QR** | Operativo; seguridad XSS verificada | Administración completa, publicación con aprobación explícita, retiro, descarga PNG QR y página pública `/q/:id` con `credentials: "omit"` y renderizado literal seguro (`web/publication/`). | En `PublicPage.jsx:58` el logo `<a href="/">` lleva al Login interno. | **Media:** paginación de `PublicationAdmin.jsx:210,218` no se deshabilita durante `pending`; retiro público destructivo en un clic sin confirmación (`PublicationEditor.jsx:184-193`); `visibilitychange` borra `item` al ocultar pestaña (`PublicPage.jsx:42-49`); `<h2>` en vez de `<h1>` (`PublicationAdmin.jsx:109`) y botones sin `type="button"`. |
| **8. Reportes y filtros (ROP-01)** | Operativo con defectos visuales/medios | Consulta `GET /api/v1/reports/shipments`, filtros de centro/rango/estado/lote, paginación keyset, protección anti-race `generation.current` y tabla accesible (`web/reports/`). | Sin exportación CSV/Excel/PDF; límite fijo en 25; requiere clic explícito `"Consultar reporte"`. | **Media:** `ReportTable.jsx:42` omite `formatCenterName` (inconsistente con `ReportFilters.jsx:23`); `ReportTable.jsx:36-41` + `style.css:1747-1760` pegan visualmente `"Despacho"`, UUID y `"Lote"` en `<th>`; `useShipmentReport.js:59-60` puede lanzar `RangeError` sin `try/catch`; falta validación cliente de rango (`<= 31 días`) y UUID en `lotId`. |

---

## 3. Estado de pruebas (auditoría `package.json` y ejecuciones reales de Fase 14)

### 3.1 Scripts revisados en `package.json`
`check`, `build`, `test`, `test:jest`, `test:coverage`, `test:integration`, `test:redis`, `test:e2e`, `format:check`, `verify:compose`, `test:compose`.

### 3.2 Resultados reales ejecutados en Fase 14 (06/12/2026)

| Suite / Validación | Comando ejecutado | Exit code | Resultado real observado |
|---|---|---|---|
| **Chequeo estático, OpenAPI y enlaces** | `npm.cmd run check` | **`0`** | `Sintaxis de módulos, límites de imports, OpenAPI y enlaces locales: OK` (40 paths OpenAPI 3.1). |
| **Build de producción frontend** | `npm.cmd run build` | **`0`** | Vite `8.3.8`: `49 modules transformed`, `dist/index.html` + `hero-campo` + CSS/JS en `253 ms`. |
| **Pruebas unitarias Node (`node:test`)** | `npm.cmd test` | **`0`** | **`68/68` aprobadas** (`60/60` de Sprint 2 + `8/8` de pruebas Sprint 3 presentes en disco). |
| **Contrato OpenAPI vs rutas Express** | `node --test tests/unit/openapi-contract.test.js` | **`0`** | **`8/8` aprobadas** (`implementados=49`, `documentadas=48`). |
| **Formato Prettier (candidatos Sprint 2)** | `npx.cmd prettier --check --end-of-line auto web tests/e2e/{first-journey,intake,quality}.spec.js tests/k6/qr-performance.js` | **`0`** | `All matched files use Prettier code style!` |
| **Suite Jest local** | `npm.cmd run test:jest` | **`1`** *(esperado)* | **`8/9` suites (`83/100` aprobadas)** en PGlite; `17` fallos esperados en `tests/jest/http-security.test.js` por su guarda fail-closed (`GITHUB_ACTIONS=true` + `jest_http:55442`). Referencia CI aprobada (`5fd294c`): `100/100`, `82,66 %` líneas. |
| **Análisis estático Flutter** | `flutter.bat analyze lib test` | **`0`** | `No issues found! (ran in 10.1s)` *(no se ejecutó build AOT en esta fase; reservado a Sprint 3)*. |
| **Pruebas unitarias y widgets Flutter** | `flutter.bat test` | **`0`** | **`39/39` aprobadas** (`24` preexistentes + `15` de remediación móvil en `api_origin_test.dart`). |
| **Inventario Playwright E2E (solo lectura)** | `node node_modules/@playwright/test/cli.js test --list` | **`0`** | **`18 tests in 7 files`** descubiertos y sintácticamente válidos. |
| **Ejecución en vivo Playwright E2E / Integración** | *No ejecutado en Fase 14* | **N/A** | **Motivo técnico verificable:** `scripts/e2e-server.js:5-15` exige `TEST_ALLOW_DB_WRITE=true` y ejecuta `migrate(db)` + `seed(db)` + escrituras E2E sobre PostgreSQL, lo cual violaría la restricción de esta fase (*"No modificar datos de bases de datos"*). Evidencia previa en disco sobre PG 18 efímero: [phase3-validation-20261205.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json) (`18/18` Playwright E2E en `43,0 s`, `133/133` integración, `2/2` Redis). |
| **Escenario k6 QR (`smoke`, solo lectura contra `localhost:3000`)** | `k6 run -e BASE_URL=http://localhost:3000 -e PUBLIC_ID=9aa2f528-ee5c-4c7e-bc1e-28a2beb9704e -e STAGE=smoke -e SUMMARY_OUT=<scratch> tests/k6/qr-performance.js` | **`0`** | **Ejecutado en vivo (20 s, 1 VU, solo lectura, evidencias previas intactas):** `30/30` HTTP 200 (`qr_valid_dto = 100 %`), `0` 429, `0` 5xx, `qr_success_ms`: `avg = 8,41 ms`, `med = 8,06 ms`, `p95 = 14,65 ms`, `p99 = 15,86 ms`, `max = 16,04 ms`. |

### 3.3 Auditoría específica de `tests/k6/qr-performance.js`
- **Solo lectura verificado:** única llamada de red es `http.get("${BASE_URL}/api/public/v1/lots/${PUBLIC_ID}", { timeout: "5s", redirects: 0 })` (línea 105).
- **Variables de entorno y validación:** `BASE_URL` (default `http://localhost:3000`), `PUBLIC_ID` (exigido UUID válido, líneas 26–30), `STAGE` (`smoke|10|50|100|stepped`, validado contra `Object.hasOwn`, líneas 80–84), `SUMMARY_OUT` (opcional). Sin credenciales ni destinos externos codificados.
- **Documentación:** comando documentado en [guia-demostracion.md](guia-demostracion.md) (líneas 195–197). *Observación menor:* `handleSummary` (líneas 172–176) retorna `{}` cuando `SUMMARY_OUT` está vacío, omitiendo el resumen tabular en stdout, y `guia-demostracion.md` no documenta `-e SUMMARY_OUT=...` ni la pausa recomendada de `>= 60 s` entre corridas.

---

## 4. Estado de la documentación (auditoría de los 8 documentos de Sprint 2)

Se auditaron [README.md](README.md), [arquitectura-implementada.md](arquitectura-implementada.md), [guia-demostracion.md](guia-demostracion.md), [matriz-cumplimiento.md](matriz-cumplimiento.md), [trazabilidad-sdd.md](trazabilidad-sdd.md), [validacion-atributos.md](validacion-atributos.md), [evidence/README.md](evidence/README.md) y `INFORME_SUSTENTACION_DOCENTE_SPRINT_2.md` *(artefacto histórico retirado posteriormente de `main` en `6cde882`)*:

1. **Enlaces locales:** **`222/222` válidos** (`0` enlaces rotos, `0` enlaces a archivos ignorados por `.gitignore`, `0` enlaces ni menciones a artefactos excluidos de Sprint 3).
2. **Rigor sobre mediciones k6:** **CONFORME.** Ningún documento presenta k6 local como capacidad máxima productiva; todos separan control de abuso (`60 req/min/IP` → 429), screening CI multi-IP (`2.000 VU` 60 s) y deuda abierta (`100 VU / 10 min`, topologías productivas/TLS/NAT).
3. **Separación de Sprint 3:** **CONFORME.** DNS, CDN, TLS público, Caddy, CD y monitoreo mensual figuran explícitamente como pendientes de Sprint 3.
4. **Cotejo de cifras contra evidencias reales:** las cifras de Jest local (`71,47 %`, `83/100`), CI remoto (`82,66 %`, `100/100`, Sonar `86,7 %`), E2E 5 pasos, k6 local/CI, Redis 24 métricas, PostgreSQL 5 planes `EXPLAIN` y D11 (`33,01 h`) coinciden con los artefactos JSON/TXT reales.
5. **Inconsistencias documentales detectadas (documentadas para decisión antes de merge):**
   - **Contradicción interna sobre D11 (24 h físicas) en 6 documentos:** párrafos históricos anteriores aún afirman "24 h pendiente / no aprobado" (`README.md:37`, `arquitectura-implementada.md:38`, `matriz-cumplimiento.md:20`, `trazabilidad-sdd.md:13`, `validacion-atributos.md:10`, `evidence/README.md:25`) mientras la sección de actualización de los mismos documentos declara D11 `33,01 h` aprobado; `guia-demostracion.md:16,18,159` aún habla de D11 como si siguiera en ejecución.
   - **Desfase del conteo Flutter tests (`24/24` vs `39/39`):** los documentos reflejan `phase3-validation-20261205.json` (`24/24`); tras incorporar el Grupo 1 de remediación móvil al PR #15, la suite real pasa a **`39/39`**. *(En cambio, `60/60` `node:test` y `5 jobs` en `ci.yml` siguen siendo exactos para el PR #15 porque los 8 tests extra y el 6.º job pertenecen a Sprint 3 excluido.)*
   - **Imprecisiones menores y 4 citas sin JSON dedicado:** `INFORME:66` indica que `/health` es la ruta extra que suma 49 (realmente `/health` está en las 48 operaciones y la 49.ª es `GET /` SPA); `guia-demostracion.md:160` cita `71,52 %` de `02ca31b` en vez de `82,66 %` de `5fd294c`; `validacion-atributos.md:89` cita `sync50 = 0,255 s` (`02ca31b`) junto a `5fd294c` (`0,267 s`); y `32/32 viewports`, `40,1 s` de integración, parada local de `repo-inventario-redis-1` y `flutter build apk --debug` no tienen JSON propio en `evidence/478a051.../`.

---

## 5. Matriz de evaluación final de Sprint 2

| Punto / Capacidad | Categoría | Evidencia | Comando / procedimiento de verificación | Resultado | Riesgo restante |
|---|---|---|---|---|---|
| Contrato OpenAPI 3.1 (40 paths / 48 ops) y límites modulares | **Completado y verificado** | Salida Fase 14 + `openapi-contract.test.js` | `npm.cmd run check` y `node --test tests/unit/openapi-contract.test.js` | **OK (`8/8`, exit `0`)** | Ninguno técnico. |
| Build frontend Vite `TRAZA / agrícola` + formato Prettier S2 | **Completado y verificado** | Salida Fase 14 (`49` módulos, `253 ms`) | `npm.cmd run build` y `npx.cmd prettier --check --end-of-line auto ...` | **OK (exit `0`)** | `format:check` estricto en Windows marca CRLF en 21 archivos históricos intactos (no afecta Linux CI). |
| Pruebas unitarias de dominio y políticas (`node:test`) | **Completado y verificado** | Salida Fase 14 (`60/60` S2; `68/68` total en disco) | `npm.cmd test` | **OK (exit `0`)** | Ninguno en alcance S2. |
| Remediación de seguridad móvil de `478a051` (manifiestos, `API_ORIGIN`, cookies, `login()`, `!migrations/*.sql`) | **Completado y verificado** | Salida Fase 14 + manifiestos Gradle combinados Fase 10/11 | `flutter.bat analyze lib test`, `flutter.bat test`, `git check-ignore` | **OK (`39/39` tests, `0` issues, Release `usesCleartextTraffic="false"`)** | Build AOT Release en Linux CI reservado a Sprint 3; warning preexistente en `integration_test/d_physical_cases.dart:214`. |
| Escenario k6 QR (`tests/k6/qr-performance.js`, EQ-01 local) | **Completado y verificado** | Corrida en vivo Fase 14 (`smoke`: `30/30` 200, `p95=14,65 ms`) + `k6-smoke-local.json` / `k6-stepped-local.json` | `k6 run -e BASE_URL=http://localhost:3000 -e PUBLIC_ID=9aa2f528-... -e STAGE=smoke tests/k6/qr-performance.js` | **OK (exit `0`, `0` 5xx)** | No certifica meseta `100 VU / 10 min` ni topología productiva; `handleSummary` sin `SUMMARY_OUT` no imprime stdout. |
| Ensayo físico Android D11 (24 h offline) | **Completado y verificado** | [d11-android-24h.json](evidence/d11-android-24h.json) | Inspección de evidencia física (`33,01 h`, `boot=16`, sync única `31→32`) | **Aprobado** | D12 (corte físico de energía) y lote de 50 capturas en SQLite Android siguen pendientes. |
| Pruebas E2E Playwright (`18/18`), Integración PG 18 (`133/133`), Redis (`2/2`) y Jest CI (`100/100`) | **Implementado, pendiente de verificación en nueva cabeza CI** | `playwright test --list` (`18` tests), `test:jest` local (`83/100` con guarda fail-closed), `phase3-validation-20261205.json` y CI `5fd294c` | Ejecución en GitHub Actions (`verify` + `jest` + `compose` + `sonar`) sobre nueva cabeza PR #15 | **Verificado previamente (05/12 y `5fd294c`); no re-ejecutado en BD local por restricción no-write** | Confirmar verde en GitHub Actions tras publicar PR #15. |
| 3 defectos funcionales Altos y 6 Medios en `web/` | **Pendiente de corrección** *(o aceptación documentada)* | Sección 2 de este informe (rutas y líneas exactas) | Auditoría de código línea por línea `web/` vs `server/` | **Defectos confirmados** (`logout` 401, `RangeError` en fechas, quitar secciones en Calidad, búsqueda `reference`, etc.) | Impacto UX/resiliencia en operación prolongada o edición de errores. |
| Contradicciones internas en 6 docs sobre D11 + desfase `24/24` vs `39/39` Flutter | **Pendiente de corrección** *(opcional previo a merge)* | Sección 4 de este informe | Auditoría documental cruzada | **222/222 enlaces OK; incoherencias textuales menores** | Posible observación en sustentación si se contrastan secciones antiguas vs actualizadas. |
| Remediación `cross-spawn 7.0.6 → 7.1.2` (`npm audit --audit-level=high`) | **Pendiente de corrección / decisión de bloqueo CI** | `phase3-validation-20261205.json:37-43` (`1 critical` en `cross-spawn`) | `npm audit --audit-level=high` en job `verify` de `.github/workflows/ci.yml` | **Riesgo de fallo en CI de PR #15** mientras `package-lock.json` quede en Sprint 3 | Puede bloquear el check `verify` del PR #15 en GitHub Actions. |
| Workflow AOT Android Release, CD (`cd-release.yml`), `compose.prod.yaml`, Caddy, backups VPS, `trust proxy`, `PGPASSWORD_FILE`, migraciones Expand-and-Contract | **Fuera del alcance de Sprint 2** | Inventario de excluidos (Sección 7) | Clasificación Git y congelamiento de alcance | **Aislados en disco para Sprint 3 (`33` archivos + `2` hunks `.gitignore`)** | No mezclar durante el staging selectivo de PR #15. |

---

## 6. Manifiesto definitivo de los 4 commits congelados para PR #15 (`47` entradas)

> **Preservación de historial:** el commit local histórico `478a05106f747d035e1a7dae6496d1fb0c8c0689` (`fix(mobile): permitir origen HTTP local, configurar cleartext traffic y resolver dependencias`) **NO se reescribe ni descarta**. El Grupo 1 se aplica inmediatamente encima como remediación aditiva, asegurando que el estado final del PR #15 sea seguro. **0 rutas duplicadas entre grupos.**

### Grupo 1 — Remediación móvil asociada a `478a051` (`7` entradas)
- **Mensaje propuesto:** `fix(mobile): restringir HTTP local y cleartext a debug y permitir migrations/*.sql`
- **Rutas exactas:**
  1. `clients/android_b/android/app/src/main/AndroidManifest.xml` (`M`)
  2. `clients/android_b/android/app/src/debug/AndroidManifest.xml` (`M`)
  3. `clients/android_b/lib/main.dart` (`M`)
  4. `clients/android_b/lib/session.dart` (`M`)
  5. `clients/android_b/lib/transport.dart` (`M`)
  6. `clients/android_b/test/api_origin_test.dart` (`??`)
  7. `.gitignore` (`M` — **exclusivamente el hunk `+!migrations/*.sql`**, línea 40; usar `git add -p .gitignore` y excluir `+!.env.prod.example` y `+backups_locales/`)

### Grupo 2 — Experiencia UI y pruebas E2E (`23` archivos)
- **Mensaje propuesto:** `feat(ui): finalizar experiencia TRAZA para Sprint 2`
- **Rutas exactas:**
  1. `index.html` (`M`)
  2. `web/Workspace.jsx` (`M`)
  3. `web/main.jsx` (`M`)
  4. `web/style.css` (`M`)
  5. `web/displayFormat.js` (`??`)
  6. `web/assets/hero-campo.jpg` (`??`)
  7. `web/components/Dashboard.jsx` (`??`)
  8. `web/components/FilterBar.jsx` (`??`)
  9. `web/components/Icons.jsx` (`??`)
  10. `web/intake/Intake.jsx` (`M`)
  11. `web/intake/Lots.jsx` (`M`)
  12. `web/intake/ReceiptForm.jsx` (`M`)
  13. `web/intake/ReceiptList.jsx` (`M`)
  14. `web/logistics/InventoryPanel.jsx` (`M`)
  15. `web/logistics/Logistics.jsx` (`M`)
  16. `web/publication/PublicPage.jsx` (`M`)
  17. `web/publication/PublicationAdmin.jsx` (`M`)
  18. `web/quality/Quality.jsx` (`M`)
  19. `web/quality/QualityLotList.jsx` (`M`)
  20. `web/reports/ReportFilters.jsx` (`M`)
  21. `tests/e2e/first-journey.spec.js` (`M`)
  22. `tests/e2e/intake.spec.js` (`M`)
  23. `tests/e2e/quality.spec.js` (`M`)

### Grupo 3 — Escenario de rendimiento k6 de QR (`1` archivo)
- **Mensaje propuesto:** `test(perf): incluir escenario k6 de QR para Sprint 2`
- **Ruta exacta:**
  1. `tests/k6/qr-performance.js` (`??` — precede al Grupo 4 para que cada commit intermedio supere `npm run check` sin enlaces rotos)

### Grupo 4 — Documentación y evidencias de Sprint 2 (`16` archivos)
- **Mensaje propuesto:** `docs(sprint02): cerrar entregables y evidencias`
- **Rutas exactas:**
  1. `INFORME_SUSTENTACION_DOCENTE_SPRINT_2.md` (`??`)
  2. `docs/06-sprint02/README.md` (`M`)
  3. `docs/06-sprint02/arquitectura-implementada.md` (`M`)
  4. `docs/06-sprint02/evidence/README.md` (`M`)
  5. `docs/06-sprint02/guia-demostracion.md` (`M`)
  6. `docs/06-sprint02/matriz-cumplimiento.md` (`M`)
  7. `docs/06-sprint02/trazabilidad-sdd.md` (`M`)
  8. `docs/06-sprint02/validacion-atributos.md` (`M`)
  9. `docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/e2e-5steps-localhost.json` (`??`)
  10. `docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/jest-coverage-summary.json` (`??`)
  11. `docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/k6-smoke-local.json` (`??`)
  12. `docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/k6-stepped-local.json` (`??`)
  13. `docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/lcov-summary.info` (`??`)
  14. `docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json` (`??`)
  15. `docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/postgres-explain-local.txt` (`??`)
  16. `docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/redis-cache-benchmark.json` (`??`)

> *Nota sobre este archivo (`docs/06-sprint02/FASE_14_AUDITORIA_FINAL_CIERRE.md`):* se conserva fuera del conteo congelado de **47 entradas** para respetar estrictamente el límite acordado; puede incluirse opcionalmente como entrada 17 del Grupo 4 (`48` total) solo si se autoriza explícitamente.

---

## 7. Elementos excluidos de Sprint 2 (conservados en disco, NO publicar en PR #15)

### 7.1 Exclusivos de Sprint 3 (`33` archivos íntegros + `2` hunks de `.gitignore`)
- **Workflows CI/CD (`4`):** `.github/workflows/android-release-validation.yml`, `.github/workflows/cd-release.yml`, `.github/workflows/ci.yml` *(diff Sprint 3)*, `.github/workflows/sprint02-measurements.yml` *(diff Sprint 3)*.
- **Infraestructura y contenedores (`4`):** `Dockerfile` *(diff Sprint 3)*, `compose.prod.yaml`, `deploy/Caddyfile`, `.env.prod.example`.
- **Hardening backend y lockfile (`5`):** `package-lock.json` (`cross-spawn 7.1.2`), `server/adapters/public-cache.js`, `server/db.js`, `server/http.js`, `server/main.js`.
- **Scripts operativos Linux y política SQL (`5`):** `scripts/backup-prod.sh`, `scripts/check-migrations-policy.js`, `scripts/deploy-release.sh`, `scripts/restore-verify.sh`, `scripts/test-deploy-rollback-sim.sh`.
- **Pruebas de hardening Sprint 3 (`2`):** `tests/unit/preprod-hardening.test.js`, `tests/unit/trust-proxy.test.js`.
- **Documentación Sprint 3 (`13`):** todos los archivos en `docs/07-sprint03/` (`PLAN_DESPLIEGUE_SPRINT_3.md`, `POLITICA_MIGRACIONES_EXPAND_CONTRACT.md`, `FASE_1` a `FASE_13`).
- **Hunks excluidos de `.gitignore` (`2`):** línea 13 (`+!.env.prod.example`) y línea 38 (`+backups_locales/`).

### 7.2 Scripts locales de Windows (`4` archivos — excluir siempre)
- `backup_db.bat`, `dev_start.bat`, `restore_laptop.bat`, `scripts/backup_laptop.ps1`.

---

## 8. Riesgos y bloqueos

### Bloqueos antes de promover PR #15 a merge definitivo en `main`
1. **Bloqueo potencial de CI (`npm audit --audit-level=high` en `verify`):** `package-lock.json` en `HEAD` (`478a051`) mantiene `cross-spawn 7.0.6` (`1 critical` en devDependency transitiva). Si CI en GitHub Actions falla en `npm audit`, deberá decidirse explícitamente si se adelanta solo la corrección de `cross-spawn` o se acepta el ajuste en `package-lock.json` para destrabar el PR #15.
2. **Validación remota CI pendiente:** `jest` (`100/100`), `laboratory`, `sonar`, `verify` (`18/18` Playwright E2E + `133/133` integración + `2/2` Redis en servicios efímeros) y `compose` deben pasar en verde sobre la nueva cabeza de `chore/preparacion-sprint02`.
3. **Decisión sobre los 3 defectos funcionales Altos en `web/`:** `logout()` bloqueado ante sesión expirada `401`, posible `RangeError` no capturado en fechas sin `ErrorBoundary` e imposibilidad de quitar secciones en borrador de Calidad.

### Riesgos no bloqueantes (aceptables o remediables en parche menor / Sprint 3)
- 6 defectos funcionales Medios en `web/` (KPIs >100/centro, `Promise.all` en Dashboard, búsqueda `reference` en Inventario, filtro de 8 productores en Admin, limpieza de `intent.current` en Acopio, formato/espaciado en `ReportTable.jsx`).
- Inconsistencias textuales menores en 6 documentos de Sprint 2 respecto a párrafos históricos de D11 y desfase `24/24` vs `39/39` Flutter tests.
- Compilación AOT Release de Android (`android-release-validation.yml`) diferida a Sprint 3 por congelamiento de alcance.
- Deudas académicas ya declaradas honestamente: D12 (corte físico de energía), lote de 50 capturas en SQLite Android, meseta `100 VU / 10 min`, EQ-03 (disponibilidad mensual) y EQ-07 (ETL/Datamart).

---

## 9. Checklist de cierre de Sprint 2

- [x] Alcance de PR #15 congelado en 4 commits (47 entradas), `0` solapamientos.
- [x] Commit histórico `478a051` preservado sin reescritura y acompañado por Grupo 1 de remediación móvil.
- [x] Artefactos de Sprint 3 (`33` archivos + `2` hunks de `.gitignore`, incluido `android-release-validation.yml`) y 4 scripts Windows aislados y conservados en disco.
- [x] `npm run check`, `npm run build`, `npm test`, `openapi-contract.test.js`, `flutter analyze lib test`, `flutter test` (`39/39`) y k6 `smoke` en vivo contra `localhost:3000` aprobados.
- [x] 222 enlaces locales de los 8 documentos de Sprint 2 verificados sin enlaces rotos ni referencias a Sprint 3.
- [x] Staging vacío (`0` archivos), BD local sin mutar y contenedores intactos.
- [ ] Autorización explícita para crear los 4 commits (con `git add -p .gitignore`) y publicar en `github` manteniendo PR #15 en Draft.
- [ ] Confirmación de CI en verde en GitHub Actions (resolviendo `cross-spawn` si bloquea `verify`).
- [ ] Decisión sobre corrección previa o diferimiento de los 3 defectos funcionales Altos y las contradicciones documentales de D11 antes de sacar PR #15 de Draft.

---

## 10. Recomendación final para el PR #15

1. **Proceder en la siguiente fase autorizada** a crear exactamente los **4 commits aditivos (47 entradas)** sobre `chore/preparacion-sprint02` (usando `git add -p .gitignore` para incorporar únicamente `+!migrations/*.sql`) y publicarlos en `github`, **manteniendo el PR #15 en estado Draft**.
2. **Evaluar inmediatamente el resultado de CI** en GitHub Actions (`jest`, `laboratory`, `sonar`, `verify`, `compose`), en particular `npm audit --audit-level=high` (`cross-spawn`).
3. **Antes de marcar PR #15 como Ready for Review y fusionar a `main`**, decidir con el equipo/docente si se aplica un commit puntual de corrección sobre los 3 defectos funcionales Altos (`logout` 401, `RangeError` en fechas y retiro de secciones en Calidad) + limpieza de los párrafos históricos de D11 y conteo `39/39` Flutter, o si se documentan como pendientes formales para iniciar el Sprint 3 sobre `main` limpio.

---

## 11. Actualización posterior a la Remediación — Fase 15 (06/12/2026)

> Los hallazgos históricos de las secciones 1–10 se conservan íntegros como línea base de auditoría. El detalle completo de las correcciones aplicadas y sus pruebas se encuentra en [FASE_15_REMEDIACION_FUNCIONAL.md](FASE_15_REMEDIACION_FUNCIONAL.md).

- **Defectos funcionales resueltos:** los **3 defectos Altos** (`H-01` logout ante 401/red, `H-02` validación de fechas sin `RangeError` y `H-03` retiro de `sample`/`dryMatter`/`discard` a `null` diferenciando `0` de ausente) y los **6 defectos Medios** (`M-01` Dashboard `Promise.allSettled` + porcentajes `<= 100%` + `listAll`, `M-02` alineación de búsqueda de Inventario con `StockEntrySummary` y visualización de detalle, `M-03` selector de productores sin límite de 8, `M-04` `createIntentTracker` + `createLatestRequestGuard` en Acopio, `M-05` `formatCenterName` y espaciado en `ReportTable`, `M-06` paginación bloqueada por `pending`/`loading` + `inFlight` + recuperación en Publicación) quedaron **corregidos y verificados**.
- **Nuevas pruebas y validaciones aprobadas:** `tests/unit/web-remediation.test.js` (`+9` pruebas → **`77/77` `node:test`**; `69/69` propios de Sprint 2), **`100/100` Jest (`9/9` suites, `exit 0`)** en PostgreSQL 18 efímero aislado (`127.0.0.1:55442`) conservando intacta la guarda fail-closed de `http-security.test.js`, **`18/18` Playwright E2E (`41,5 s`, `exit 0`)** sobre el frontend remediado (`55` módulos Vite) en contenedores efímeros aislados, **`8/8` OpenAPI**, y **`39/39` Flutter** con `flutter analyze lib test` limpio (`0` hallazgos).
- **Consistencia documental cerrada:** se resolvieron las contradicciones sobre D11 en los 6 documentos de Sprint 2 + `guia-demostracion.md`, se actualizó el conteo Flutter a `39/39`, se precisó `/health` vs `GET /` SPA en `INFORME_SUSTENTACION_DOCENTE_SPRINT_2.md` y se transparentaron las 4 métricas secundarias sin JSON dedicado.
- **Manifiesto actualizado de PR #15 (`4` commits aditivos sobre `478a051`):** pasa de `47` a **`62` entradas candidatas** (`Grupo 1: 7`, `Grupo 2: 36` [+13 archivos de remediación y pruebas], `Grupo 3: 1`, `Grupo 4: 18` [+`FASE_14` y `FASE_15`]), manteniéndose `0` solapamientos y estricta exclusión de los `33` archivos + `2` hunks `.gitignore` de Sprint 3 y los `4` scripts locales de Windows.
- **Bloqueos remanentes antes de merge definitivo a `main`:** únicamente (1) verificar si `npm audit --audit-level=high` en CI (`verify`) falla por `cross-spawn 7.0.6` mientras `package-lock.json` siga en Sprint 3 y (2) confirmar los checks remotos de GitHub Actions en verde tras publicar el PR #15 en Draft.

