# Informe Técnico de Sustentación Docente — Sprint 2

**Proyecto:** `TRAZA / agrícola` — Plataforma de Trazabilidad y Gestión Comercial de Palta Hass (*Del campo al origen*)  
**Repositorio:** `Trazabilidad-Agricola-Arquitectura` (`chore/preparacion-sprint02`)  
**SHA base auditado:** `478a05106f747d035e1a7dae6496d1fb0c8c0689` *(con cambios locales verificados de Fases 2 y 3, pendientes de commit autorizado)*  
**SHA de referencia CI remoto:** `5fd294c76f360d09ab1ade5c2d870b30d3754234` (Jest 100/100, 82,66 % líneas, screening 2.000 VU) y `d0a2fc916494b5ef75f4b40ff816e03703c635f9` (6 checks CI aprobados)  
**Fecha de consolidación:** 05/12/2026  

> **Declaración de alcance y honestidad técnica:** Este informe consolida evidencias ejecutadas y reproducibles del Sprint 2. Distingue explícitamente lo **implementado**, lo **probado en entorno local/CI** y lo **pendiente para despliegue productivo (Sprint 3)**. Ninguna sección sustituye la evaluación ni aprobación docente.

---

## 1. Descripción General del Proyecto

`TRAZA / agrícola` es un sistema de software agroindustrial diseñado para gestionar la trazabilidad extremo a extremo de lotes de **Palta Hass** desde el registro georreferenciado del productor y parcela hasta la captura de cosecha (web y móvil offline), recepción y consolidación en centro de acopio, evaluación manual de control de calidad, control de inventario/cuarentena/despachos, consulta pública verificable mediante código QR y reportería operativa.

## 2. Problema y Solución Propuesta

### Problema identificado
En cadenas agroexportadoras de Palta Hass, el registro fragmentado en campo, las zonas sin conectividad estable, las discrepancias de peso en acopio, el control manual de calidad sin historial inmutable y la exposición riesgosa de datos comerciales privados dificultan demostrar el origen verificable de cada lote y controlar mermas, duplicidades o entregas inconsistentes.

### Solución implementada
- **Backend monolítico modular** (Node.js 24, Express 5, Zod 4) con fronteras claras entre dominio, aplicación y repositorios SQL.
- **Persistencia transaccional** en PostgreSQL 18 con restricciones `CHECK`/`FK`/`UNIQUE`, triggers de integridad, `Unit of Work`, auditoría atómica y claves de idempotencia (`Idempotency-Key`).
- **Caché desacoplada** en Redis 8 para la consulta pública QR con degradación segura (`noCache`) y prevalencia obligatoria de PostgreSQL (`FOR SHARE`) ante retiros de publicación.
- **Cliente web React 19 / Vite 8** rediseñado bajo la identidad **TRAZA / agrícola · Del campo al origen**, con control de acceso por rol/centro, buscadores en tiempo real y filtros por estados reales del backend.
- **Cliente móvil Android (Flutter)** en `clients/android_b` con bóveda segura, outbox SQLite durable y sincronización idempotente (incrementos B, C y pruebas físicas D01–D11).

## 3. Arquitectura Implementada

El sistema adopta un **Monolito Modular** con separación inspirada en **Clean Architecture / Puertos y Adaptadores** (documentado en [modelo-c4.md](docs/04-modelo-c4/modelo-c4.md) y [arquitectura-implementada.md](docs/06-sprint02/arquitectura-implementada.md)):

- **Capa de Dominio (`*domain.js`):** reglas puras, validaciones Zod y aritmética exacta (`BigInt` en milésimos de kg) sin dependencias de Express, `pg` ni adaptadores HTTP.
- **Capa de Aplicación (`*application.js`):** orquestación de casos de uso, autorización, idempotencia, control de concurrencia optimista (`expectedVersion`) y registro de auditoría dentro de transacciones.
- **Capa de Adaptadores / Infraestructura (`*repository.js`, `*-http.js`, `server/db.js`, `server/adapters/public-cache.js`):** consultas SQL parametrizadas, controladores Express y adaptador Redis.
- **Composition Root (`server/composition.js`):** único punto de ensamblado e inyección de dependencias para todos los servicios y puertos.

> **Límite declarado:** El comprobador automático `scripts/check.js` valida 0 imports de infraestructura en `*domain.js` y 0 imports cruzados entre los 8 módulos mediante análisis estático (regex); esto respalda la disciplina de dependencias, pero no constituye por sí solo una certificación absoluta de Clean Architecture en toda la base de código.

## 4. Descripción de los Ocho Módulos del Backend

| Módulo (`server/modules/`) | Responsabilidad principal |
| :--- | :--- |
| **`access`** | Autenticación con contraseñas saladas (`scrypt`), sesiones hasheadas (`SHA-256`), RBAC por rol y concesiones por centro (`center_grants`), alcance por parcelas y auditoría. |
| **`producers`** | Alta y consulta de productores y parcelas georreferenciadas con aislamiento multi-organización. |
| **`harvest`** | Captura en línea de cosechas/pre-lotes con idempotencia, además de catálogo y recibos de sincronización offline (`sync-*`). |
| **`intake`** | Recepción en centro de acopio, cálculo exacto de peso neto (`bruto - tara`), temperatura original, revisión independiente de discrepancias (prohibida autoaprobación) y confirmación. |
| **`traceability`** | Consolidación de recepciones compatibles (mismo productor, parcela, fecha local Lima, organización y centro) en lotes inmutables preservando su composición. |
| **`publication`** | Revisión explícita de campos públicos permitidos (`lotCode`, `stages`), generación de PNG QR, consulta anónima con DTO mínimo, caché Redis y retiro inmediato. |
| **`logistics`** | Admisión en cuarentena, liberación condicionada a calidad `closed/accepted`, reserva de lote completo, despacho, salida física, cancelación previa y entrega total conservando `A = H + T + E` sin doble descuento. |
| **`reports`** | Consulta operativa parametrizada **ROP-01** (`GET /api/v1/reports/shipments`) por centro, rango UTC y paginación por cursor `(departed_at, id)`. |

## 5. Flujo Funcional Extremo a Extremo

1. **Origen (`admin`):** registra productores y parcelas georreferenciadas.
2. **Cosecha (`collector` / app Android):** captura pre-lotes con cantidad declarada, fecha con zona horaria e `Idempotency-Key` UUID.
3. **Acopio (`intake`):** registra peso bruto/tara y temperatura original; si existe discrepancia, exige revisión independiente de otro usuario antes de confirmar y consolidar el lote.
4. **Calidad (`quality`):** crea borrador de evaluación, registra pesos individuales, materia seca, descartes y temperaturas; solo permite cierre manual (`accepted`, `observed`, `rejected`) cuando todas las recepciones tienen temperatura original.
5. **Trazabilidad Pública QR (`publication`):** publica exclusivamente el DTO aprobado (`lotCode`, `stages`), genera el QR PNG y expone `/q/:id` y `/api/public/v1/lots/:id` de forma anónima; el retiro bloquea de inmediato la consulta pública.
6. **Inventario y Despachos (`logistics`):** admite el lote en cuarentena, lo libera si Calidad está cerrada y aprobada, prepara despacho, registra transporte/destino, reserva, confirma salida física y confirma entrega total conservando el balance exacto.
7. **Reportes (`reports`):** consulta salidas y entregas por centro y rango UTC mediante cursor.

## 6. API REST y Contrato OpenAPI 3.1

- Contrato canónico: [openapi.json](docs/03-diseno-de-software/openapi.json).
- Validación automatizada: `npm.cmd run check` (`@apidevtools/swagger-parser`) y `tests/unit/openapi-contract.test.js` verifican **40 paths**, **48 operaciones documentadas** (incluyendo `GET /health`) frente a **49 rutas montadas** en Express (la ruta adicional no-API corresponde a `GET /` para la SPA), coincidencia exacta de métodos HTTP, parámetros de ruta, esquemas de error, sesión y cabeceras CSRF.
- Ningún contrato REST ni payload JSON fue alterado durante el rediseño del frontend.

## 7. Persistencia (PostgreSQL 18) y Caché (Redis 8)

- **PostgreSQL 18.7:** 8 migraciones transaccionales (`migrations/001_initial.up.sql` a `008_harvest_sync.up.sql`) con claves compuestas, restricciones `CHECK`, índices específicos y triggers de transición de estados. `EXPLAIN (ANALYZE, BUFFERS)` en corte `478a051` ([postgres-explain-local.txt](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/postgres-explain-local.txt)) confirmó uso de `Index Scan` en `lots_public_id_key` (`0,058 ms` / `0,035 ms`) y en índices compuestos de ROP-01 (`0,091 ms`).
- **Redis 8.12.0 y desacoplamiento (`server/adapters/public-cache.js`):** implementa el puerto `get/set/delete/close` con `noCache` como fallback explícito, `disableOfflineQueue: true`, timeout `150 ms` y reconexión exponencial.
- **Integridad sobre velocidad:** cada lectura pública ejecuta `publicGate` (`FOR SHARE`) en PostgreSQL antes de aceptar un hit de caché y valida el `contentHash` del JSON almacenado. En benchmark local ([redis-cache-benchmark.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/redis-cache-benchmark.json)), el caché caliente redujo las consultas SQL de **60 a 30** (eliminando el 100 % de lecturas de `snapshot`) y toleró 30/30 errores de Redis inaccesible con fallback a PostgreSQL *(la evidencia serializada de recuperación tras caída/reinicio de Redis corresponde a CI `5fd294c`, `cache-recovery.json`)*.

## 8. Seguridad (DevSecOps y Controles Implementados)

- **Sesiones y cookies (`server/http.js`):** cookie `session` con `httpOnly: true`, `sameSite: "strict"`, `secure: production`, `path: "/api/v1"`, expiración 8 h y hash `SHA-256` en BD.
- **Protección CSRF y Origin:** todas las operaciones mutantes exigen cabecera `X-CSRF-Token` vinculada a la sesión y validación estricta de `Origin`.
- **Cabeceras y límites:** `helmet()`, `Cache-Control: no-store`, límite de cuerpo JSON `16kb`, `rateLimit` en `/api/v1/auth/login` (`20 req / 15 min`) y en `/api/public/v1` (`60 req / min / IP`).
- **RBAC y aislamiento:** denegación por defecto (`access/domain.js`), aislamiento por `organization_id`, asignaciones de parcela y concesiones granulares por centro (`403 CENTER_FORBIDDEN`), más ocultamiento `404` ante recursos fuera de ámbito.
- **Privacidad QR:** el endpoint público `/api/public/v1/lots/:id` solo retorna `["lotCode", "stages"]` y el cliente web usa `credentials: "omit"` y `cache: "no-store"`.
- **Auditoría de secretos y dependencias (05/12/2026):**
  - **0 secretos versionados** en el índice Git (`.env`, llaves y dumps excluidos en `.gitignore`).
  - `npm audit --omit=dev --audit-level=high`: **0 vulnerabilidades** en dependencias de producción.
  - `npm audit --audit-level=high` (incluyendo `devDependencies`): **20 vulnerabilidades (1 crítica en `cross-spawn` 7.0.0–7.1.0 + 19 moderadas en `glob`/`minimatch` transitivas de Jest/c8)**. Se registra como hallazgo abierto para actualización controlada de dependencias de desarrollo antes de despliegue.

## 9. Principios SOLID y Patrones de Diseño

Documentados en detalle en [arquitectura-implementada.md](docs/06-sprint02/arquitectura-implementada.md):
- **SRP:** separación de validación pura (`*domain.js`), orquestación/idempotencia (`*application.js`) y SQL (`*repository.js`).
- **OCP / LSP:** sustitución transparente entre `redisCache` y `noCache` sobre el puerto de caché en `publicationService`.
- **DIP:** inyección de repositorios, `unitOfWork` y servicios colaboradores desde `server/composition.js`.
- **ISP (parcial):** puertos acotados para cosecha/publicación, reconociendo explícitamente que el objeto `access` compartido aún expone más métodos de los que requiere cada consumidor individual.
- **Patrones verificados:** *Repository*, *Composition Root*, *Unit of Work* (rollback real probado ante fallo de auditoría), *Adapter* (`public-cache.js`) y *Transactional Outbox* (cliente móvil Android SQLite).

## 10. Pruebas Automatizadas (Ejecución Real Consolidada)

| Suite / Comando | Entorno de ejecución | Resultado exacto | Evidencia |
| :--- | :--- | :--- | :--- |
| `npm.cmd run check` | Local (05/12/2026) | **OK** (0 errores) | [phase3-validation-20261205.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json) |
| `npm.cmd run build` | Local Vite 8.3.8 (05/12/2026) | **OK** (49 módulos, 216 ms) | [phase3-validation-20261205.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json) |
| `npm.cmd test` (`node:test`) | Local Node 24.21 (05/12/2026) | **60 / 60 aprobadas** | [phase3-validation-20261205.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json) |
| `npm.cmd run test:jest` | Local PGlite (05/12/2026) | **8/9 suites (83 / 83 aprobadas)**; `http-security.test.js` (17 tests) detenido por guarda *fail-closed* CI | [phase3-validation-20261205.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json) |
| `npm run test:jest` (CI) | GitHub Actions PG 18 (`5fd294c`) | **9/9 suites (100 / 100 aprobadas)** | [verification-ci.json](docs/06-sprint02/evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/verification-ci.json) |
| `npm.cmd run test:redis` | Contenedor efímero Redis 8 (05/12/2026) | **2 / 2 aprobadas** | [phase3-validation-20261205.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json) |
| `npm.cmd run test:integration` | Contenedores efímeros PG 18 + Redis 8 (05/12/2026) | **133 / 133 aprobadas** | [phase3-validation-20261205.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json) |
| `npm.cmd run test:e2e` (Playwright) | Contenedores efímeros PG 18 + Redis 8 + Chrome (05/12/2026 y Fase 15) | **18 / 18 aprobadas** (43,0 s el 05/12; re-verificado en Fase 15) | [phase3-validation-20261205.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json) |
| `flutter test` (`clients/android_b`) | Local Flutter (05/12/2026 → Fase 12/15) | **39 / 39 aprobadas** (`24/24` el 05/12 + `15` de seguridad Release en Fases 10 y 12) | [phase3-validation-20261205.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json) y [FASE_15_REMEDIACION_FUNCIONAL.md](docs/06-sprint02/FASE_15_REMEDIACION_FUNCIONAL.md) |
| Ensayo físico Android D11 | Dispositivo HONOR `boot=16` (21/11/2026) | **Aprobado (33,01 h reales)**, SQLite intacto y sync única | [d11-android-24h.json](docs/06-sprint02/evidence/d11-android-24h.json) |

## 11. Cobertura de Código

Se mantienen explícitamente separadas las métricas distintas de cobertura (sin mezclarlas):
- **Jest local (PGlite, corte `478a051`):** `2.857 / 3.997` líneas = **71,47 %** sobre los 45 archivos de `server/**/*.js` (sin exclusiones).
- **Jest remoto CI (PostgreSQL 18, SHA `5fd294c`):** `3.304 / 3.997` líneas = **82,66 %** sobre los mismos 45 archivos de `server/**/*.js`.
- **SonarCloud código nuevo (SHA `d0a2fc9`):** **86,6 %** (métrica combinada líneas/condiciones incluyendo herramientas y laboratorio, Quality Gate ≥ 80 % aprobado).

## 12. Resultados de Rendimiento y Carga (`k6`)

Se distinguen rigurosamente tres perfiles de evaluación (evidencias en [resultados-capacidad.md](docs/06-sprint02/resultados-capacidad.md) y [validacion-atributos.md](docs/06-sprint02/validacion-atributos.md)):

1. **Control de abuso desde una sola IP compartida (local `tests/k6/qr-performance.js` `478a051` y CI `5fd294c`):**
   - Local `smoke` (1 VU, 20 s): `30/30` HTTP 200, `p95 = 24,44 ms`, `0 % 5xx`.
   - Local `stepped` (`1→10→50→100 VU`, 60 s, 1 IP loopback): `4.802` peticiones (`79,47 req/s`), `60` HTTP 200 (`p95 = 25,02 ms`, `p99 = 28,47 ms`), `4.742` HTTP 429 (`98,75 %`, activación exacta desde la petición #61 por política `60 req/min/IP`), `0 % 5xx`.
   - CI `5fd294c` abuso 10 VU / 1 IP: `1.320/1.500` HTTP 429, `0` 5xx (`exit 99`). **Demuestra control de abuso, no saturación de hardware.**
2. **Screening de capacidad con múltiples IP reales (CI `5fd294c`, `k6 localIPs` 127.16.0.1–127.16.7.208):**
   - Escalado `smoke → 10 → 50 → 100 → 250 → 500 → 1.000 → 2.000 VU` (meseta de 60 s, 2.000 claves IP observadas por servidor): etapa `2.000 VU` registró **`33.987` HTTP 200 válidos**, **`0` HTTP 429**, **`0` HTTP 5xx**, `p95 = 2,266 ms`, `p99 = 5,253 ms`, `313,68 req/s` promedio de etapa. **No constituye certificación de capacidad productiva** (entorno runner aislado, meseta corta, solo lectura QR sin TLS/NAT/escrituras concurrentes).
3. **Prueba sostenida `100 VU / 10 min` (EQ-01):** **Pendiente** de ejecución en entorno dedicado con topología representativa (NAT/TLS/proxy).

## 13. Integración y Entrega Continua (CI/CD)

- **CI implementado ([.github/workflows/ci.yml](.github/workflows/ci.yml)):** 5 jobs automatizados (`jest`, `laboratory`, `sonar`, `verify`, `compose`) con PostgreSQL 18, Redis 8, `npm audit --audit-level=high`, `format:check`, `check`, `node:test`, `unittest` de backup, `test:redis`, `test:integration`, `build`, Playwright `test:e2e`, cobertura LCOV a SonarQube y verificación Compose con reinicio.
- **CD (Entrega/Despliegue Continuo):** **Pendiente.** La planificación de despliegue y entrega continua corresponde al Sprint 3 y está fuera del alcance del PR #15.

## 14. Mejoras de Interfaz y Experiencia de Usuario (Fase 2)

- **Identidad visual empresarial (`TRAZA / agrícola · Del campo al origen`):** paleta agroindustrial (`#1B4332`, `#2D6A4F`, `#40916C`, `#D8F3DC`, `#F8F9FA`, `#FFFFFF`, `#1B2923`), tipografía clara, tarjetas limpias con sombras suaves y bordes `8px–12px`.
- **Pantalla de inicio de sesión:** hero split-screen con paisaje de huertos de Palta Hass (`web/assets/hero-campo.jpg`), cuatro pilares de confianza, cadena visual de trazabilidad, tarjeta de autenticación con toggle accesible de clave y nota de seguridad HttpOnly/CSRF/RBAC.
- **Navbar y Dashboard (`web/Workspace.jsx`, `web/components/Dashboard.jsx`):** navegación condicionada estrictamente por RBAC con isotipo de hoja, perfil/rol/centro activo y panel **Inicio** alimentado únicamente con consultas reales a la API (KPIs, barras de distribución por estado y accesos rápidos).
- **Buscadores en tiempo real y filtros por estado real (`web/components/FilterBar.jsx`):** incorporados en Productores/Parcelas, Pre-lotes, Recepciones de Acopio, Lotes consolidados, Control de Calidad, Inventario, Despachos y Publicación QR, utilizando exclusivamente los estados reales definidos por el backend.
- **Limpieza profesional de textos (`web/displayFormat.js`):** formateador de presentación pura que sustituye nombres demostrativos en UI (`Agrícola Valle Sagrado`, `Parcela Los Laureles - Sector A`, `Centro de Acopio Norte`) preservando `Fundo Agrícola El Mirador S.A.C.`, `Parcela Hatun Pampa`, todos los UUIDs, payloads JSON, `scripts/seed.js` y la base de datos.
- **Accesibilidad y responsive:** revisado visualmente en `320px`, `768px`, `1024px` y `1440px` *(revisión de sesión Fase 2, sin archivo de captura/JSON dedicado en el repositorio)* y **18/18 pruebas Playwright E2E aprobadas**.

## 15. Matriz de los 16 Criterios Generales del Trabajo Final

Fuente transcrita: [docs/05-sprint01/matriz-trabajo-final.md](docs/05-sprint01/matriz-trabajo-final.md) *(pendiente de cotejo con el PDF original; sin ponderaciones ni calificaciones inventadas)*.

| N.º | Criterio original transcrito | Estado | Sustento y brecha explícita |
| :---: | :--- | :--- | :--- |
| **1** | Identificación del problema y requerimientos | **Cumplido** | RF-01–13, HU, actores, drivers y restricciones en `docs/01-analisis-de-sistema/`. |
| **2** | Análisis y diseño del sistema | **Cumplido parcialmente** | SDD 03–08, modelo conceptual y OpenAPI 3.1 (40 paths); RF-02 y ETL/Datamart no implementados. |
| **3** | Arquitectura de bajo y alto nivel | **Cumplido** | C1–C4 implementados vs objetivo + monolito modular en 8 módulos y `composition.js`. |
| **4** | Desarrollo basado en SDD | **Cumplido parcialmente** | Especificaciones y trazabilidad SDD documentadas; significado/expectativa docente de SDD por ratificar. |
| **5** | Pruebas unitarias e integración | **Cumplido** | 60/60 `node:test` *(+9 de remediación web Fase 15 → 69/69 S2)*, 133/133 integración PG 18, 2/2 Redis 8, 39/39 Flutter (`24/24` el 05/12 + `15` seguridad Release) y 100/100 Jest (`5fd294c` CI y PG 18 efímero en Fase 15). |
| **6** | Pruebas End to End | **Cumplido** *(alcance web + D11 móvil)* | 18/18 Playwright E2E aprobadas en web + D11 Android físico 33,01 h; D12 energía y lote Android 50 capturas pendientes. |
| **7** | Interfaz y experiencia de usuario | **Cumplido parcialmente** | Interfaz web `TRAZA / agrícola` completada, responsive (`320–1440px`) y validada con 18/18 E2E; pendiente estudio de usabilidad con usuarios de campo. |
| **8** | Escalabilidad del frontend y backend | **Cumplido parcialmente** | Screening CI 2.000 VU multi-IP; instancia única con rate-limit en memoria; pendiente escalado horizontal y `100 VU / 10 min`. |
| **9** | Escalabilidad de base de datos | **Cumplido parcialmente** | PG 18.7 con índices y `EXPLAIN (ANALYZE, BUFFERS)`; pendiente alta cardinalidad y replicación. |
| **10** | Configuración de dominio/subdominio DNS y CDN | **Pendiente** | Sin dominio, TLS público ni CDN activos; planificado en Sprint 3. |
| **11** | Implementación de caché | **Cumplido** | Redis 8.12.0 + adaptador `public-cache.js` (`noCache`), 2/2 `test:redis`, benchmark y degradación validados. |
| **12** | CI/CD | **Cumplido parcialmente** | CI automatizado completo en `.github/workflows/ci.yml`; CD a entorno persistente pendiente (Sprint 3). |
| **13** | Pruebas de carga k6 | **Cumplido parcialmente** | Scripts y resultados empíricos local (`1→100 VU`) y CI (`2.000 VU` 60 s); falta meseta `100 VU / 10 min`. |
| **14** | Código fuente y base de datos en GitHub | **Cumplido parcialmente** | Código, migraciones y seeds versionados sin secretos; rama `chore/preparacion-sprint02` pendiente de commit/fusión autorizados. |
| **15** | Informe final | **Cumplido** | Consolidado en este documento con trazabilidad por SHA y evidencias verificables. |
| **16** | Presentación y dominio del tema | **Pendiente** | Se evalúa durante la sustentación oral del estudiante. |

## 16. Resultados de las 8 Actividades Oficiales del Sprint 2 (A1–A8)

Referencia completa y trazabilidad histórica por SHA en [docs/06-sprint02/matriz-cumplimiento.md](docs/06-sprint02/matriz-cumplimiento.md):
- **A1 (Estilo arquitectónico):** Monolito modular en 8 módulos y `composition.js` verificados por `npm.cmd run check`.
- **A2 (Enfoque/patrón arquitectónico):** Dominio, aplicación, repositorios y puertos con inyección de dependencias.
- **A3 (SDD aceptación y tareas):** Especificaciones 03–08 y ROP-01 trazadas a suites de prueba (`trazabilidad-sdd.md`).
- **A4 (REST y OpenAPI):** OpenAPI 3.1 (40 paths) validado + 133/133 integración HTTP/SQL + 18/18 Playwright E2E.
- **A5 (Análisis de BD y caché):** `EXPLAIN (ANALYZE, BUFFERS)` en PostgreSQL 18 + benchmark Redis frío/caliente/`noCache`/degradado + 2/2 `test:redis`.
- **A6 (SOLID y patrones):** SRP, OCP/LSP, DIP, Repository, Composition Root, UoW y Outbox verificados con límites explícitos.
- **A7 (Jest y CI):** 100/100 Jest y 82,66 % líneas en CI (`5fd294c`) + 83/83 Jest local + 60/60 `node:test` + Sonar gate ≥ 80 %.
- **A8 (EQ y k6 hasta 2.000 VU):** Screening CI `2.000 VU` (60 s, 33.987 HTTP 200, 0 429/5xx) y control de abuso local/CI documentados; EQ-01 (`100 VU / 10 min`), EQ-03 (SLA mensual) y EQ-07 (ETL/Datamart) siguen pendientes.

## 17. Estado de los 5 Entregables Oficiales del Sprint 2 (E1–E5)

- **E1 — Código organizado según arquitectura:** Cumplido en rama `chore/preparacion-sprint02` (pendiente de commit/fusión autorizada).
- **E2 — Primera versión funcional:** Cumplido y verificado en Docker Compose (`http://localhost:3000`), con 18/18 E2E Playwright, 133/133 integración y 39/39 Flutter.
- **E3 — API OpenAPI/Swagger:** Cumplido en [docs/03-diseno-de-software/openapi.json](docs/03-diseno-de-software/openapi.json) (40 paths validados).
- **E4 — Jest y reporte de cobertura:** Cumplido con artefactos HTML/LCOV en CI (`5fd294c`: 100/100 Jest, 82,66 % líneas) y ejecución local PGlite (83/83).
- **E5 — Evidencias/resultados de calidad:** Cumplido parcialmente con evidencias sanitizadas por SHA (`evidence/`), conservando límites abiertos (EQ-01 sostenido, D12 energía, lote Android 50, EQ-03 mensual, EQ-07 ETL/Datamart).

## 18. Capturas y Evidencias Verificables

- Evidencia técnica Fase 3 (05/12/2026): [phase3-validation-20261205.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json).
- Evidencia local `478a051` (recorrido E2E 5 pasos): [e2e-5steps-localhost.json](docs/06-sprint02/evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/e2e-5steps-localhost.json) *(el resto de artefactos del corte figuran listados en [evidence/README.md](docs/06-sprint02/evidence/README.md))*.
- Evidencia física Android D11 (33,01 h): [d11-android-24h.json](docs/06-sprint02/evidence/d11-android-24h.json).
- Evidencia CI remoto `5fd294c` (100/100 Jest, 2.000 VU screening, SEC-01–08): [verification-ci.json](docs/06-sprint02/evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/verification-ci.json).
- Inspección visual del rediseño `TRAZA / agrícola` realizada en `http://localhost:3000` (Inicio de sesión, Dashboard, Productores y parcelas, Cosecha y pre-lotes, Acopio y recepción, Control de calidad, Inventario y logística, y Consulta pública QR) durante la sesión interactiva de Fase 2 *(sin archivos de imagen versionados en el repositorio)*.

## 19. Limitaciones Técnicas y Hallazgos Abiertos

1. **No listo para producción:** el sistema opera actualmente en entorno local Docker Compose (`http://localhost:3000`) sin HTTPS/TLS público, sin dominio DNS/CDN y sin pipeline CD (alcance del Sprint 3).
2. **`npm audit` completo (`devDependencies`):** 1 vulnerabilidad crítica transitiva en `cross-spawn` (7.0.0–7.1.0) y 19 moderadas en `glob`/`minimatch` (Jest/c8); **0 vulnerabilidades** en dependencias de producción (`--omit=dev`).
3. **Formateo Prettier global:** `npm.cmd run format:check` falla en 23–24 archivos previos no intervenidos por finales de línea CRLF en Windows; todos los archivos modificados/creados en Fases 2 y 3 pasan Prettier sin advertencias.
4. **Excepción de snapshot QR histórico:** la publicación `f5f4ca17-f840-4186-91fa-87e0f6cb3aa8` conserva el texto `"Cosecha ficticia documentada."` en su JSON firmado (`content_hash`), mantenido intacto para no vulnerar integridad ni auditoría.
5. **Escenarios EQ aún abiertos:** EQ-01 sostenido (`100 VU / 10 min`), EQ-02 móvil completo (D12 corte abrupto de energía y lote de 50 capturas en SQLite Android real), EQ-03 (disponibilidad mensual ≥ 99,5 %), RF-02 (certificaciones) y EQ-07 (ETL/Datamart).

## 20. Conclusiones

El Sprint 2 alcanza una base **técnicamente sólida, reproducible y defendible para sustentación docente**: arquitectura modular verificable, 100 % de las pruebas funcionales en verde (`69/69` unitarias `node:test` de Sprint 2, `100/100` Jest en PG 18 efímero y CI `5fd294c` con `82,66 %` cobertura backend, `133/133` integración PostgreSQL 18, `2/2` Redis 8, `18/18` Playwright E2E sobre el nuevo frontend y `39/39` Flutter) y una interfaz profesional **TRAZA / agrícola · Del campo al origen** que preserva íntegros los contratos REST y controles de seguridad. Las brechas de infraestructura pública, TLS, DNS/CDN, CD y monitoreo continuo corresponden a la planificación de despliegue del Sprint 3 y quedan fuera del alcance del PR #15.
