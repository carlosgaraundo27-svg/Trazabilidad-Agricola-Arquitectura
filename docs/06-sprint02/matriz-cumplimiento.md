# Matriz de cumplimiento de Sprint 2

Fuente: [PDF oficial completo y dossier](fuentes-y-alcance.md). Estados de evidencia, no calificaciones. **C =02ca31bd03dc1626bc9f0c610405b8a673c0fe07**, [fuente](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/tree/02ca31bd03dc1626bc9f0c610405b8a673c0fe07). [V local](evidence/02ca31bd03dc1626bc9f0c610405b8a673c0fe07/verification.json); [R remoto](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/actions/runs/44809169009); [M laboratorio](evidence/02ca31bd03dc1626bc9f0c610405b8a673c0fe07/lab/run.json). C conserva código productivo del corte anterior; cambios posteriores del registrador/CI se verifican por su propio SHA en [PR15](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/15).

Nuevo corte **S=5fd294c76f360d09ab1ade5c2d870b30d3754234**: [CI100 Jest / 52 node:test/82,66 %](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/verification-ci.json), [protocolo separado de capacidad](capacidad-y-permisos.md). C/V/R/M de abajo conservan su atribución histórica; S no sustituye el SHA de evidencias previas.

Verificación integral local **L=478a05106f747d035e1a7dae6496d1fb0c8c0689** (25/11/2026 contra Docker Compose `localhost:3000`, sin intervenir Android): [E2E 5 pasos](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/e2e-5steps-localhost.json), [Jest 83/83 + 71,47 %](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/jest-coverage-summary.json), [EXPLAIN PostgreSQL](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/postgres-explain-local.txt), [benchmark Redis + degradación en vivo](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/redis-cache-benchmark.json), [k6 smoke](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/k6-smoke-local.json) y [k6 1→10→50→100 VU](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/k6-stepped-local.json). Evidencia física Android D11 (33,01 h) vinculada en [d11-android-24h.json](evidence/d11-android-24h.json).

## Ocho actividades oficiales

| ID | Actividad | Evidencia por SHA y localización | Resultado | Faltante para cierre |
| --- | --- | --- | --- | --- |
| A1 | Implementar estilo arquitectónico | C: server/composition.js; [C4](../04-modelo-c4/modelo-c4.md), V/check y R/verify | Monolito modular; imports actuales verificados. | Revisión exhaustiva/ratificación docente. |
| A2 | Aplicar enfoque/patrón arquitectónico | C: server/modules/harvest/application.js; [arquitectura](arquitectura-implementada.md) | Dominio, aplicación, repositorios y adaptadores con inyección de dependencias. | Chequeo estático parcial, contratos dinámicos. |
| A3 | SDD: aceptación y tareas implementadas | C: [RF/especificaciones/tareas/pruebas](trazabilidad-sdd.md) | Trazabilidad preparada y suites de negocio ampliadas. | Criterios móviles/agrícolas y RF parciales explícitos. |
| A4 | REST funcional y OpenAPI/Swagger | C: [contrato canónico](../03-diseno-de-software/openapi.json), V/check, R/verify/Compose | OpenAPI3.1,40 paths validados; integración HTTP y Playwright aprobados remotamente. | Demo/visor manual; cada endpoint no se aprueba solo por check estático. |
| A5 | Analizar base y caché | C/M y S: [SQL/Redis ejecutados](resultados-capacidad.md), [protocolo](capacidad-y-permisos.md) | Planes/índices reales; Redis frío/caliente/degradado y caída/reconexión del mismo adaptador;3 contaminaciones HTTP saneadas en S. | Escala/repeticiones, TTL/evicciones y recuperación extensa; sin garantía de mejora o disponibilidad. |
| A6 | SOLID y patrones cuando corresponda | C: [código y límites concretos](arquitectura-implementada.md), tests/jest/persisted-business.test.js; R/verify | SRP/DIP sustentados, Repository/Composition Root/UoW; rollback real en pruebas. | No certifica SOLID global ni todas las implementaciones/contratos. |
| A7 | Jest y CI recomendado | S: tests/jest, jest.config.js, CI; [reporte](reporte-verificacion.md) y [checks](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/ci-remoto.json) | **100 Jest / 52 node:test;3.304/3.997 líneas,82,66 % PostgreSQL remoto**, mismos45 archivos. HTML/LCOV publicados e importados. | Cobertura parcial de HTTP/contención. Sonar86,7 % de código nuevo, gate80 intacto; no es el porcentaje Jest. PDF sin mínimo. |
| A8 | EQ y k6 progresivo hasta2.000 VU | S: [run](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/lab/run.json), [resultados](resultados-capacidad.md), [EQ](validacion-atributos.md) | Abuso1IP1320/1500 HTTP429/exit99 conservado. Screening de capacidad llegó2.000 VU con2000 claves reales,33.987 respuestas correctas y0 429/5xx; p95/p99/recursos registrados. | Meseta corta60s; falta100 VU / 10 min y topologías productivas/NAT/TLS/IPv6. Android D12 energía/lote 50 *(D11 24 h aprobado posteriormente en [d11-android-24h.json](evidence/d11-android-24h.json))*, disponibilidad mensual y ETL siguen pendientes. |

## Cinco entregables oficiales

| ID | Entregable | Paquete y SHA | Estado | Faltante explícito |
| --- | --- | --- | --- | --- |
| E1 | Código organizado según arquitectura | C: fuente, [arquitectura/SOLID/patrones](arquitectura-implementada.md), V/check | Preparado en rama PR15 separada; producción preservada. | Integración no autorizada; PR14/15 abiertos sin fusión. |
| E2 | Primera versión funcional | C/R: [guía reproducible](guia-demostracion.md), [recorrido histórico](../05-sprint01/evidencia-primer-recorrido.md) | verify/Compose/HTTP/Playwright remotos aprobados; versión base conservada. | Demo manual y aceptación móvil completa. |
| E3 | API OpenAPI/Swagger | C: [contrato](../03-diseno-de-software/openapi.json), V/check, ejemplos de guía | Contrato validado, visor reproducible descrito. | No hay visor servido por producto; demostración manual pendiente. |
| E4 | Jest y reporte de cobertura | S: [reporte](reporte-verificacion.md), artifact jest-coverage-S HTML/LCOV14d | 100 Jest/82,66 %, sin reducir alcance; node:test52/Playwright/Flutter conservados. Sonar importa LCOV;86,7 % nuevo es otra métrica. | Cobertura backend parcial; React/Flutter fuera de Jest. Gate S aprobado,80 intacto; revisar checks propios de cabeza final. |
| E5 | Evidencias/resultados de calidad | S: [resultados nuevos](resultados-capacidad.md), [evidencia](evidence/README.md), [EQ](validacion-atributos.md) | Parcial: permisos definidos15/15, Redis 3/3, recuperación funcional, screening2000 y control de abuso reales en runner; fallos preservados. | No aceptación completa: estabilidad prolongada, representatividad productiva, móvil, disponibilidad mensual y ETL/Datamart. |

Pruebas con dobles/VM son simulaciones de comportamiento; SQL/Redis/HTTP/k6 del runner son ejecuciones reales con ficción. Ninguna fila equivale a aceptación completa del Sprint ni disponibilidad de producción.

---

## Actualización Fase 2 y Fase 3 — Validación técnica final (05/12/2026, trabajo local sobre `478a051`)

Evidencia consolidada sin sobrescribir los cortes históricos `C`, `S` ni `L`: [phase3-validation-20261205.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/phase3-validation-20261205.json), [evidence/README.md](evidence/README.md) y el documento histórico `INFORME_SUSTENTACION_DOCENTE_SPRINT_2.md` *(retirado posteriormente de `main` en `6cde882`)*.

### Evidencias verificadas en el corte de trabajo actual (sin commit/push)

- **Rediseño frontend (`TRAZA / agrícola · Del campo al origen`)**: nueva pantalla de inicio de sesión con hero agrícola y toggle accesible de contraseña, Navbar profesional con isotipo de hoja, perfil/rol/centro y cierre de sesión, Dashboard **Inicio** con KPIs consultados exclusivamente de la API real, formularios estructurados, buscadores en tiempo real y filtros por estados reales del backend (`FilterBar.jsx`), formateador de presentación puro (`web/displayFormat.js`) sin tocar PostgreSQL ni `scripts/seed.js`, y rediseño de consulta pública QR (`PublicPage.jsx`).
- **Compilación y contratos**: `npm.cmd run build` (49 módulos, 0 errores) y `npm.cmd run check` **OK** (8 módulos, 0 imports prohibidos en dominios/cruzados, OpenAPI 3.1 con 40 paths, enlaces locales válidos).
- **Suites automatizadas ejecutadas el 05/12/2026**:
  - `node:test` (`npm.cmd test`): **60/60 aprobadas**.
  - `Jest` local (`npm.cmd run test:jest`): **8/9 suites (83/83 pruebas en PGlite)** aprobadas; `tests/jest/http-security.test.js` (17 pruebas) mantiene su guarda *fail-closed* exigiendo runner CI y `jest_http:55442` (referencia CI aprobada en SHA `5fd294c`: **100/100 Jest, 82,66 % líneas**).
  - `test:redis` (contenedor efímero aislado `redis:8-alpine`): **2/2 aprobadas**.
  - `test:integration` (contenedores efímeros aislados `postgres:18` + `redis:8-alpine`): **133/133 aprobadas**.
  - `test:e2e` (Playwright + Chrome sobre contenedores efímeros aislados + frontend rediseñado): **18/18 aprobadas** (43,0 s), incluyendo verificación responsive sin desbordamiento horizontal en `320px`, `768px`, `1024px` y `1440px`.
  - `flutter test` (`clients/android_b`): **24/24 aprobadas** el 05/12/2026 *(ampliado a **39/39 aprobadas** tras la remediación de seguridad Release en Fases 10 y 12, con `flutter analyze lib test` sin hallazgos)*.
- **Infraestructura local viva**: PostgreSQL `18.7`, Redis `8.12.0` (`PONG`) y `GET http://localhost:3000/health` → `{"status":"ok"}` saludables, sin alterar volúmenes.
- **Seguridad y dependencias**: 0 secretos en archivos versionados; `npm audit --omit=dev --audit-level=high` → **0 vulnerabilidades** en producción; `npm audit --audit-level=high` completo reporta **1 crítica en devDependency transitiva (`cross-spawn` 7.0.0–7.1.0)** y **19 moderadas (`glob`/`minimatch` en Jest/c8)**, documentadas como hallazgo abierto para remediación controlada.
- **Excepción documentada en QR público**: la publicación histórica `f5f4ca17-f840-4186-91fa-87e0f6cb3aa8` conserva `"Cosecha ficticia documentada."` en su snapshot JSON inmutable con `content_hash` en PostgreSQL y `publication.spec.js` valida renderizado literal; se mantiene sin alteración para preservar integridad criptográfica y de auditoría.

### Resumen diferenciado de los 16 criterios transcritos (`docs/05-sprint01/matriz-trabajo-final.md`)

> Esta tabla mantiene la separación estricta respecto a las 8 actividades (`A1–A8`) y los 5 entregables (`E1–E5`) del Sprint 2. Fuente de redacción: transcripción del estudiante en [matriz-trabajo-final.md](../05-sprint01/matriz-trabajo-final.md) (pendiente de cotejo con el PDF original; sin aprobación docente inferida).

| N.º | Criterio original transcrito | Estado real (05/12/2026) | Evidencia y límite verificable |
| :---: | :--- | :--- | :--- |
| **1** | Identificación del problema y requerimientos | **Cumplido** | Catálogo RF-01–13, HU, actores, drivers y restricciones en `docs/01-analisis-de-sistema/`; cotejo pendiente con PDF original. |
| **2** | Análisis y diseño del sistema | **Cumplido parcialmente** | SDD 03–08, modelo conceptual y OpenAPI 3.1 (40 paths) verificados; RF-02 y ETL/Datamart fuera de implementación. |
| **3** | Arquitectura de bajo y alto nivel | **Cumplido** | C1–C4 implementados vs objetivo + monolito modular en 8 módulos (`server/modules/*`), Composition Root y UoW; chequeo estático parcial (no certifica Clean Architecture global por sí solo). |
| **4** | Desarrollo basado en SDD | **Cumplido parcialmente** | Especificaciones 03–08 y [trazabilidad-sdd.md](trazabilidad-sdd.md) vinculadas a código y pruebas; pendiente ratificación docente del estándar SDD esperado. |
| **5** | Pruebas unitarias e integración | **Cumplido** | 60/60 `node:test` *(+9 pruebas de remediación web en Fase 15 → 69/69 S2)*, 133/133 integración PostgreSQL 18, 2/2 Redis 8, 39/39 Flutter (`24/24` el 05/12 + `15` de seguridad Release), 100/100 Jest (`5fd294c` CI y PG 18 efímero en Fase 15, 82,66 % líneas en CI). |
| **6** | Pruebas End to End | **Cumplido** *(alcance web + D11 móvil)* | 18/18 Playwright E2E aprobadas sobre la nueva UI + ensayo físico Android D11 (33,01 h); pendientes D12 energía y lote de 50 capturas en SQLite Android real. |
| **7** | **Interfaz y experiencia de usuario** | **Cumplido parcialmente** *(interfaz web completada; UX de campo móvil/estudio con usuarios pendientes)* | Rediseño completo `TRAZA / agrícola`, Navbar RBAC, Dashboard con API real, formularios, buscadores/filtros por estado real, verificación responsive en `320–1440px` *(revisión visual manual en sesión Fase 2, sin artefacto JSON dedicado)* y 18/18 E2E aprobadas; falta validación de usabilidad con usuarios reales en campo. |
| **8** | Escalabilidad del frontend y backend | **Cumplido parcialmente** | Screening CI 2.000 VU multi-IP (`5fd294c`) ejecutado; instancia única con rate-limit en memoria; faltan réplicas horizontales, rate-limit compartido y meseta `100 VU / 10 min`. |
| **9** | Escalabilidad de base de datos | **Cumplido parcialmente** | PostgreSQL 18.7 con migraciones 001–008, índices y `EXPLAIN (ANALYZE, BUFFERS)` verificados; faltan pruebas de alta cardinalidad y réplicas. |
| **10** | Configuración de dominio/subdominio DNS y CDN | **Pendiente** | Sin dominio DNS, TLS público ni CDN activos (la planificación de despliegue corresponde al Sprint 3 y queda fuera del alcance del PR #15). |
| **11** | Implementación de caché | **Cumplido** | Redis 8.12.0 activo, adaptador desacoplado `redisCache`/`noCache` en `public-cache.js`, 2/2 `test:redis`, degradación y saneamiento SEC-08 probados; `publicGate FOR SHARE` prevalece sobre caché. |
| **12** | CI/CD | **Cumplido parcialmente** | CI completo en `.github/workflows/ci.yml` (5 jobs); CD a entorno persistente pendiente (diseñado en plan de Sprint 3). |
| **13** | Pruebas de carga k6 | **Cumplido parcialmente** | `tests/k6/qr-performance.js` (local `1→100 VU` con límite `60 req/min/IP`) y CI `5fd294c` (`2.000 VU` 60 s multi-IP); falta meseta sostenida `100 VU / 10 min`. |
| **14** | Código fuente y base de datos en GitHub | **Cumplido parcialmente** | Código, migraciones 001–008 y seeds versionados sin secretos; rama `chore/preparacion-sprint02` con cambios locales pendientes de commit/fusión autorizados. |
| **15** | Informe final | **Cumplido** | Consolidado originalmente en `INFORME_SUSTENTACION_DOCENTE_SPRINT_2.md` *(retirado posteriormente de `main` en `6cde882`)*; trazabilidad de evidencias y límites preservada en [validacion-atributos.md](validacion-atributos.md) y [evidence/README.md](evidence/README.md). |
| **16** | Presentación y dominio del tema | **Pendiente** | Sujeto a sustentación oral y defensa personal del estudiante ante la docente. |

---

## Actualización Fase 19 — Remediación local de Quality Gate SonarCloud (07/12/2026, sobre `3028f842`)

- **Diagnóstico remoto sobre `3028f842` (Run `47744228795` / Check `146389503174`):** `jest`, `verify`, `compose` y `laboratory` aprobaron; `sonar` falló por New Code Coverage `67.6 % < 80 %`, Security Rating `C` (`xml:S6358`, `xml:S5332` en `src/debug/AndroidManifest.xml`) y Reliability Rating `C` (`javascript:S9383` en `PublicationAdmin.jsx`, `javascript:S8786` x2 en `displayFormat.js`, `javascript:S6772` en `ReceiptForm.jsx`).
- **Remediación local aplicada (sin commit/push, sin supresiones ni exclusiones):** corrección raíz de las 6 incidencias de seguridad/confiabilidad, ampliación real de `jest.config.js` a `web/**/*.{js,jsx}` con `17` nuevas pruebas Jest (`11/11` suites · `117/117` aprobadas en PG 18 efímero), `+1` prueba de manifiestos Android en Flutter (`40/40`), `77/77` `node:test`, `8/8` OpenAPI y `18/18` Playwright E2E aprobadas. Cobertura proyectada en código nuevo: **84.35 %** (pendiente de verificación oficial de SonarCloud en GitHub Actions tras autorización de publicación). Detalle en [FASE_19_REMEDIACION_SONAR.md](FASE_19_REMEDIACION_SONAR.md).
