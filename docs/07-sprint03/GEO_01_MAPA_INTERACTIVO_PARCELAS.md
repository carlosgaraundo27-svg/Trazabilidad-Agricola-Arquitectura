# GEO-01 — Implementación de Mapa Interactivo y Georreferenciación de Parcelas en TRAZA

- **Proyecto:** TRAZA — Trazabilidad Agrícola
- **Repositorio oficial:** `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`
- **Baseline verificado (`github/main`):** `6cde882fa1d4fbb3e425e8e953d50a062d6c128a` (`v0.2.0` + cierre documental)
- **Worktree aislado:** `wt-geo-01-mapa-parcelas` (rama `feat/geo-01-interactive-parcel-map` desde `6cde882fa1d4fbb3e425e8e953d50a062d6c128a`)
- **Estado de publicación Git:** Preparado para integración en PR contra `main` tras corrección de enlaces rotos heredados en `docs/06-sprint02/` (sin merge ni despliegue).

---

## Clasificación de estado

| Categoría | Elementos |
| --- | --- |
| **Implementado** | `web/maps/mapConfig.js`, `web/maps/maps.css`, `web/maps/ParcelLocationPicker.jsx`, `web/maps/ParcelMapPreview.jsx`, integración en `Admin` (`ParcelRegistryView`), `Harvest` (`HarvestOriginLocation`), `Intake` (`ReceiptForm`, `ReceiptList`, `Lots`) y `Quality` (`QualityLotList` cuando existe autorización `intake:read`), endurecimiento CSP `img-src` en `server/http.js`, exposición autorizada de `latitude`/`longitude` en `GET /api/v1/intake/origins` (`server/modules/producers/repository.js` + `openapi.json`), corrección de 3 enlaces rotos al informe retirado en `docs/06-sprint02/{FASE_14_AUDITORIA_FINAL_CIERRE,matriz-cumplimiento}.md`, pruebas unitarias, Jest, integración y Playwright E2E. |
| **Validado localmente** | `npm run check` (`exit 0`, módulos + OpenAPI 40 paths + enlaces locales), `npm test` (96/96), Jest + cobertura en 14 suites no restringidas a CI (123/123; cobertura estimada de código nuevo **85.89 %**), `npm run build` (Vite 8 con code-splitting de Leaflet), Prettier (`--check --end-of-line auto` sobre todo el repositorio), `npm audit --audit-level=high` (0 hallazgos high/critical), integración PostgreSQL 18 efímero (`api.test.js`, `intake.test.js`, `publication.test.js`: 38/38), Playwright E2E en Chrome real (`first-journey.spec.js`, `intake.spec.js`, `parcel-map.spec.js`: 8/8, 0 errores de página, 0 violaciones CSP, 0 llamadas a geocodificadores externos), sonda separada a OpenStreetMap (`HTTP 200 image/png`). |
| **Pendiente de CI** | Ejecución completa de los 7 jobs en GitHub Actions (`verify`, `compose`, `jest` incluyendo `http-security.test.js` condicionado a `GITHUB_ACTIONS=true`, `flutter`, `python`, `laboratory`, `sonar`) y verificación de Quality Gate de SonarCloud en el PR. |
| **Dependiente del proveedor externo** | Disponibilidad en tiempo real de teselas de `https://tile.openstreetmap.org/{z}/{x}/{y}.png` (servicio comunitario *best-effort* sin SLA garantizado) y permisos/precisión de `navigator.geolocation` en el dispositivo del usuario. |

---

## 1. Problema inicial

En el baseline `6cde882fa1d4fbb3e425e8e953d50a062d6c128a`, el registro de parcelas en la vista administrativa **Productores y parcelas** (`web/main.jsx`) exigía digitar manualmente dos campos numéricos crudos (`Latitud` y `Longitud`), sin referencia geográfica visual ni validación espacial asistida. Además:

- La tabla de parcelas mostraba únicamente pares numéricos planos sin vista cartográfica individual ni panorama general.
- En **Cosecha** (`Harvest`), **Acopio** (`ReceiptForm`, `ReceiptList`, `Lots`) y **Calidad** (`QualityLotList`), el operador solo veía el nombre de la parcela sin poder consultar visualmente su ubicación de origen.

---

## 2. Arquitectura y baseline

- **Baseline verificado:** `6cde882fa1d4fbb3e425e8e953d50a062d6c128a` (`github/main`).
- **Aislamiento:** Worktree nuevo `wt-geo-01-mapa-parcelas` en modo detached HEAD; sin modificar `repo-inventario`, sin tocar worktrees históricos, sin alterar `origin` (`all-refs.bundle`) ni contenedores permanentes (`repo-inventario-app-1`, `repo-inventario-db-1`, `repo-inventario-redis-1`).
- **Decisión arquitectónica:** Respetar los límites modulares existentes (Backend Node.js 24 / Express 5, Frontend React 19 / Vite 8, PostgreSQL 18, OpenAPI 3.1). La carga de `leaflet` y `react-leaflet` se realiza mediante importación dinámica segura para el cliente (`useLeafletModules`), evitando fallos en renderizado SSR/Node de Jest y logrando *code-splitting* automático en Vite para que las rutas sin mapa (como `/q/:id` público o el Login) no descarguen la librería cartográfica.

---

## 3. Modelo de datos existente

La auditoría previa al código confirmó que el modelo relacional ya cubría por completo las coordenadas de parcela sin necesidad de migraciones nuevas ni tablas GIS adicionales:

- `migrations/001_initial.up.sql`: `producers.parcels` define `latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90)` y `longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180)`.
- `server/modules/producers/domain.js`: `parcelInput` (Zod `.strict()`) valida `producerId`, `name`, `latitude` (`-90..90`) y `longitude` (`-180..180`).
- `server/modules/producers/repository.js`: `createParcel` y `listParcels` ya persisten y devuelven `latitude` y `longitude` bajo control de organización y asignación.
- **No duplicación:** No se agregaron columnas ni tablas nuevas, no se modificó ninguna migración histórica (`migrations/001`–`008`), y no se copiaron coordenadas en `harvest.harvests`, `intake.receipts.origin`, `traceability.lots` ni `logistics`.

---

## 4. Biblioteca cartográfica elegida

Se seleccionaron e instalaron con versiones exactas en `package.json` y `package-lock.json`:

- `leaflet@1.9.4`
- `react-leaflet@5.0.0` (peer dependencies verificadas: `react: "^19.0.0"`, `react-dom: "^19.0.0"`, `leaflet: "^1.9.0"` — totalmente compatible con React `19.3.1`).

Motivos técnicos:

1. Ecosistema estándar de código abierto sin facturación ni tokens propietarios.
2. Impacto mínimo en el grafo de dependencias (solo 3 paquetes añadidos; `npm audit --audit-level=high` concluye con código `0`, sin vulnerabilidades altas ni críticas).
3. Marcador SVG verde propio de TRAZA (`L.divIcon` en `web/maps/mapConfig.js`), evitando problemas de rutas de iconos PNG por defecto en bundles Vite y eliminando peticiones a orígenes externos de iconos.

---

## 5. Proveedor de mapas y atribución

Toda la configuración cartográfica está centralizada en [`web/maps/mapConfig.js`](../../web/maps/mapConfig.js):

- **URL de teselas:** `https://tile.openstreetmap.org/{z}/{x}/{y}.png` (HTTPS).
- **Atribución visible obligatoria:** `© OpenStreetMap contributors`.
- **Centro visual inicial:** Ayacucho, Perú (`lat: -13.16`, `lng: -74.22`, `zoom: 12`). Es únicamente un encuadre inicial y **nunca** se coloca marcador ni se guarda automáticamente.
- **Uso responsable:** Caché HTTP estándar del navegador, sin precarga masiva, sin descarga offline de teselas, sin movimiento simulado y sin servicios de geocodificación externos.
- **Advertencia de operación (proveedor externo):** Los servidores públicos de OpenStreetMap operan con disponibilidad *best-effort* y **no ofrecen SLA de producción**. Al centralizar la URL en `mapConfig.js`, puede sustituirse en el futuro por un proveedor contratado o servidor propio de teselas sin modificar los componentes.

---

## 6. Selector interactivo

Implementado en [`web/maps/ParcelLocationPicker.jsx`](../../web/maps/ParcelLocationPicker.jsx) y estilizado en [`web/maps/maps.css`](../../web/maps/maps.css):

- **Título y coherencia visual:** Sección **Seleccionar ubicación de la parcela** integrada dentro de la tarjeta blanca `Registrar parcela`, usando la paleta forest/emerald de TRAZA.
- **Estado visual explícito:** Insignia `Sin ubicación seleccionada` (ámbar) vs `Ubicación seleccionada` (verde suave) + mensaje de ayuda `Haz clic sobre el mapa para seleccionar la ubicación de tu parcela.`.
- **Interacción:**
  - Clic sobre el mapa coloca o desplaza el marcador verde y actualiza latitud/longitud a **6 decimales** de forma inmediata, sin peticiones al backend.
  - Arrastrar el marcador (`dragend`) actualiza ambas coordenadas con la misma precisión.
  - Popup informativo sobre el marcador con coordenadas seleccionadas.
  - Botón **`Centrar`** (reencuadra sobre el marcador activo o sobre el centro visual inicial sin seleccionarlo).
  - Botón **`Limpiar ubicación`** (elimina marcador, vacía campos y deshabilita inmediatamente `Guardar parcela`).
  - Botón opcional **`Usar mi ubicación`**: invoca `navigator.geolocation.getCurrentPosition` únicamente tras clic explícito del administrador (nunca `watchPosition`), maneja denegación (`code: 1`), indisponibilidad (`code: 2`) y timeout (`code: 3`), y ubica el marcador para revisión/ajuste antes de guardar.
- **Accesibilidad y validación:** Campos `Latitud` y `Longitud` sincronizados bidireccionalmente con el marcador para acceso por teclado/lectores de pantalla, vacíos por defecto (sin valores de ejemplo preseleccionados), validación estricta `-90..90` y `-180..180`, prevención de doble envío (`if (busy) return`) y bloqueo del botón `Guardar parcela` cuando no existe una ubicación válida.

---

## 7. Integración con productores y parcelas

En `Admin` ([`web/main.jsx`](../../web/main.jsx)):

- El formulario `Registrar parcela` incorpora `ParcelLocationPicker` y solo envía `{ producerId, name, latitude, longitude }` a `POST /api/v1/parcels` al pulsar `Guardar parcela`.
- La tabla `Parcelas registradas` conserva parcela y productor, muestra coordenadas compactas a 6 decimales y agrega la columna `Mapa` con el botón **`Ver mapa`** por fila (despliega `ParcelMapPreview` en modo solo lectura).
- El encabezado de `Parcelas registradas` añade el botón desplegable **`Ver mapa general`** para visualizar todos los marcadores de las parcelas autorizadas filtradas (obtenidas de `GET /api/v1/parcels`), con `fitBounds` automático y popups mostrando nombre de parcela, productor y coordenadas.

---

## 8. Integración con cosecha

En `Harvest` ([`web/main.jsx`](../../web/main.jsx)):

- Al seleccionar un productor y una parcela asignada, se despliega el componente reutilizable `ParcelLocationSummary` con nombre de parcela, coordenadas a 6 decimales y acceso **`Ver ubicación`** (abre `ParcelMapPreview` de solo lectura).
- Al cambiar de parcela o productor, la ubicación se actualiza automáticamente.
- Se preservan el filtro de productor y las restricciones de asignación; el envío a `POST /api/v1/pre-lots` continúa enviando únicamente `parcelId` (sin duplicar coordenadas).

---

## 9. Integración con acopio

La auditoría verificó que los operadores de centro (`acopio@example.test`, rol `viewer` con concesión `intake:read`) no poseen `parcel:read` y reciben `403` en `GET /api/v1/parcels`. Para respetar RBAC y evitar duplicar coordenadas en `intake.receipts`:

- Se amplió mínimamente la consulta interna autorizada `producersRepository.intakeOrigins` ([`server/modules/producers/repository.js`](../../server/modules/producers/repository.js)) con `r.latitude, r.longitude` (ya filtrada por `organization_id` y ejecutada únicamente tras validar `intake:read` en el centro).
- Se actualizó el esquema `IntakeCandidate` en [`docs/03-diseno-de-software/openapi.json`](../03-diseno-de-software/openapi.json), dejando intacto `IntakeOrigin` (el snapshot JSONB guardado en recibos y aportes no copia coordenadas).
- En [`web/intake/Intake.jsx`](../../web/intake/Intake.jsx), `buildParcelLocationIndex(data.origins)` construye un índice por `parcelId` que se reutiliza en:
  - [`web/intake/ReceiptForm.jsx`](../../web/intake/ReceiptForm.jsx): al elegir un pre-lote muestra productor, parcela de origen, coordenadas y botón **`Ver ubicación`**.
  - [`web/intake/ReceiptList.jsx`](../../web/intake/ReceiptList.jsx): muestra resumen compacto de origen y acceso **`Ver ubicación`** por recepción.

---

## 10. Integración con lotes y calidad

- **Lotes consolidados en Acopio** ([`web/intake/Lots.jsx`](../../web/intake/Lots.jsx)): reutiliza `ParcelLocationSummary` mediante `parcelLocations` indexado por `parcelId`, conservando el vínculo de trazabilidad sin copiar coordenadas en el lote.
- **Control de Calidad** ([`web/quality/Quality.jsx`](../../web/quality/Quality.jsx) y [`web/quality/QualityLotList.jsx`](../../web/quality/QualityLotList.jsx)):
  - Si la cuenta cuenta además con concesión autorizada `intake:read` sobre el centro activo, carga el índice de ubicación de `/intake/origins` y muestra el mismo componente `ParcelLocationSummary` con **`Ver ubicación`**.
  - Si la cuenta solo tiene permisos `quality:*` (sin `intake:read` ni `parcel:read`), no ejecuta llamadas no autorizadas ni fabrica coordenadas, omitiendo limpiamente el visor de mapa.
- **Logística:** No se modificó ninguna regla de despacho, reserva ni entrega; la ubicación agrícola de la parcela nunca se confunde con el destino logístico.

---

## 11. Seguridad y privacidad

- **CSP estricta ([`server/http.js`](../../server/http.js)):** Se añadió únicamente el origen exacto `https://tile.openstreetmap.org` a `img-src` (`"img-src": ["'self'", "data:", "https://tile.openstreetmap.org"]`). No se usa `img-src *`, no se relajó `default-src`, `script-src`, `frame-ancestors`, `object-src` ni `HSTS`.
- **Autorización y auditoría intactas:** `POST /api/v1/parcels` mantiene `parcel:create`, validación Zod, verificación de productor/organización, transacción y registro en `access.audit`. No se creó ningún endpoint no autorizado de edición de coordenadas.
- **Privacidad QR pública:** `server/publication-http.js`, `server/modules/publication/*`, `web/publication/PublicPage.jsx`, la caché pública y el DTO `publicDto` permanecen **sin cambios**. Las coordenadas exactas de parcelas nunca se exponen en `/api/public/v1/lots/:id` ni en `/q/:id` (verificado por pruebas unitarias, Jest e integración).
- **Cero fugas a terceros:** Las pruebas E2E verificaron `0` peticiones a servicios de geocodificación externos (`nominatim`, Google, etc.) y `0` violaciones CSP (`securitypolicyviolation`).

---

## 12. Pruebas realizadas

### Resultados validados localmente

| Suite / Validación | Comando / Alcance | Resultado |
| --- | --- | --- |
| Verificación de contratos y enlaces | `npm run check` (módulos `server/modules/*`, OpenAPI 40 rutas, YAML, enlaces `docs/` y `tecnologia/`) | **PASS (`exit 0`)** tras corregir los 3 enlaces rotos heredados en `docs/06-sprint02/` |
| Pruebas unitarias Node (`node:test`) | `npm test` (incluye `tests/unit/parcel-map.test.js` y `tests/unit/http-hardening.test.js`) | **PASS — 96/96** |
| Jest + cobertura (suites locales) | `npm run test:jest -- --testPathIgnorePatterns=http-security.test.js --coverage` | **PASS — 14/14 suites, 123/123 tests** (`web/maps/mapConfig.js` 100 %, `ParcelMapPreview.jsx` 91.77 %, `ParcelLocationPicker.jsx` 72.4 %, cobertura estimada de código nuevo **85.89 %**) |
| Integración PostgreSQL 18 efímero | `tests/integration/{api,intake,publication}.test.js` sobre contenedor desechable `traza-geo01-pg-ephemeral` (eliminado al finalizar) | **PASS — 38/38** (incluye subtest GEO-01 de `/intake/origins`, aislamiento de organización/centro y no duplicación en `receipt.origin`) |
| Playwright E2E (Chrome real) | `tests/e2e/{first-journey,intake,parcel-map}.spec.js` (teselas OSM sustituidas por PNG 1x1 local para aislar funcionalidad) | **PASS — 8/8** (clic, mover marcador, arrastrar marcador, limpiar deshabilita envío, geolocalización denegada y aceptada sin `watchPosition`, persistencia `/parcels`, `Ver mapa`, `Ver mapa general`, Harvest cambio de parcela sin lat/lng en `/pre-lots`, Acopio `ReceiptForm`, aislamiento `otro@example.test`, 0 errores JS, 0 violaciones CSP, 0 llamadas a geocodificadores) |
| Disponibilidad externa de teselas OSM (separada) | `HEAD https://tile.openstreetmap.org/12/1203/2197.png` | **HTTP 200 `image/png`** (dependiente del proveedor externo en el momento de consulta) |
| Build de producción Vite 8 | `npm run build` | **PASS** (`leaflet-src-*.js`, `lib-*.js`, `leaflet-*.css` en chunks versionados `/assets/*`) |
| Formato Prettier | `npx prettier --check --end-of-line auto server web scripts tests *.js *.json .github/workflows/ci.yml compose*.yaml` | **PASS** |
| Auditoría de dependencias | `npm audit --audit-level=high` | **PASS** (0 vulnerabilidades high/critical) |

### Observaciones y elementos pendientes de CI

1. **`tests/jest/http-security.test.js`:** Conserva su guarda original (`GITHUB_ACTIONS === "true"`). No se simuló `GITHUB_ACTIONS=true` localmente; su ejecución real se valida en el job `jest` de GitHub Actions.
2. **Corrección documental aplicada (`docs/06-sprint02/`):** Se retiraron únicamente los 3 enlaces rotos a `../../INFORME_SUSTENTACION_DOCENTE_SPRINT_2.md` en `docs/06-sprint02/FASE_14_AUDITORIA_FINAL_CIERRE.md` (línea 73) y `docs/06-sprint02/matriz-cumplimiento.md` (líneas 38 y 75), conservando la evidencia histórica como texto plano con nota de archivo retirado en `6cde882` y enlazando a documentos vigentes (`evidence/README.md`, `validacion-atributos.md`). Tras el ajuste, `npm run check` concluye en `exit 0`.

---

## 13. Capturas de la interfaz

Capturas obtenidas durante la ejecución E2E real en Chromium (con teselas base sustituidas por marcador neutral determinista para aislar las pruebas funcionales de la red externa; la carga real de teselas de OpenStreetMap fue verificada de forma separada):

1. **Selector interactivo en `Registrar parcela` (Admin):**
   ![Selector interactivo de ubicación en Registrar parcela](assets/geo01-admin-picker.png)
2. **Mapa general de parcelas autorizadas (Admin):**
   ![Mapa general de parcelas autorizadas](assets/geo01-admin-overview.png)
3. **Ubicación de parcela seleccionada en Cosecha (`Harvest`):**
   ![Ubicación de parcela en Cosecha](assets/geo01-harvest-location.png)
4. **Ubicación de origen del pre-lote en Acopio (`ReceiptForm` y `ReceiptList`):**
   ![Ubicación de origen en Acopio](assets/geo01-intake-origin.png)

---

## 14. Cambios de archivos

### Archivos nuevos
- `web/maps/mapConfig.js` — configuración cartográfica centralizada, validación, formato a 6 decimales, geolocalización segura, índice de ubicaciones y marcador SVG.
- `web/maps/maps.css` — estilos integrados con la identidad visual de TRAZA y soporte responsivo.
- `web/maps/ParcelLocationPicker.jsx` — selector interactivo con clic, arrastre, centrado, limpieza, geolocalización opcional y entradas accesibles sincronizadas.
- `web/maps/ParcelMapPreview.jsx` — visor de solo lectura individual/general y componente reutilizable `ParcelLocationSummary`.
- `tests/unit/parcel-map.test.js` — pruebas unitarias Node de configuración, validación, geolocalización y privacidad QR.
- `tests/jest/web-maps.test.js` — pruebas Jest + cobertura de componentes cartográficos e integraciones de módulos.
- `tests/e2e/parcel-map.spec.js` — prueba E2E completa en navegador real (selección, persistencia, módulos, aislamiento, CSP y cero geocodificación externa).
- `docs/07-sprint03/GEO_01_MAPA_INTERACTIVO_PARCELAS.md` y `docs/07-sprint03/assets/geo01-*.png`.

### Archivos modificados
- `package.json` y `package-lock.json` — adición exacta de `leaflet@1.9.4` y `react-leaflet@5.0.0`.
- `server/http.js` — inclusión exclusiva de `https://tile.openstreetmap.org` en directiva CSP `img-src`.
- `server/modules/producers/repository.js` — adición de `r.latitude, r.longitude` en `intakeOrigins` (solo consulta interna autorizada; sin duplicación en snapshots de recibos).
- `docs/03-diseno-de-software/openapi.json` — actualización de `IntakeCandidate` con `latitude` y `longitude` (`IntakeOrigin` intacto).
- `web/main.jsx` — integración de `ParcelLocationPicker`, tabla con `Ver mapa` y mapa general en `Admin`; integración de `ParcelLocationSummary` en `Harvest`.
- `web/intake/Intake.jsx`, `web/intake/ReceiptForm.jsx`, `web/intake/ReceiptList.jsx`, `web/intake/Lots.jsx` — reutilización de `ParcelLocationSummary` vía índice por `parcelId`.
- `web/quality/Quality.jsx`, `web/quality/QualityLotList.jsx` — visualización condicional de ubicación de origen cuando la cuenta posee autorización `intake:read`.
- `tests/unit/http-hardening.test.js`, `tests/jest/http-hardening.test.js`, `tests/integration/intake.test.js` — aserciones CSP `img-src` y cobertura de integración de `/intake/origins`.
- `docs/06-sprint02/FASE_14_AUDITORIA_FINAL_CIERRE.md`, `docs/06-sprint02/matriz-cumplimiento.md` — corrección de 3 enlaces rotos al informe retirado en `6cde882` preservando el registro histórico como texto.

---

## 15. Limitaciones y futuras mejoras

1. **Edición posterior de coordenadas de parcelas:** No existe actualmente un caso de uso autorizado con auditoría para reubicar parcelas ya creadas; en esta fase se mantiene estrictamente la creación y visualización. Una futura edición requerirá permiso dedicado (`parcel:update`), auditoría explícita y política sobre parcelas ya asociadas a cosechas históricas.
2. **Proveedor cartográfico de producción:** OpenStreetMap público es *best-effort* sin SLA. Antes de pasar a operación continua de alto tráfico deberá evaluarse un proveedor de teselas con SLA o servidor propio actualizando únicamente `TILE_LAYER_URL` y `img-src`.
3. **Ubicación en Calidad para roles exclusivamente `quality:*`:** Actualmente solo se muestra si la sesión también cuenta con `intake:read`; si funcionalmente se decide que `calidad@example.test` consulte coordenadas de origen, deberá aprobarse explícitamente la extensión del contrato `GET /api/v1/quality/lots`.
4. **Ubicación generalizada en QR público:** Las coordenadas exactas permanecen privadas. Cualquier divulgación pública futura (por ejemplo, región o distrito) deberá diseñarse como decisión funcional independiente y aprobada, nunca exponiendo latitud/longitud exactas.
