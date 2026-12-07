# Validación EQ y análisis preparado

Fuente: [siete escenarios Sprint 1](../01-analisis-de-sistema/08-escenarios-atributos-calidad.md). Los valores numéricos mantienen su carácter de **propuestas por validar**. Mediciones nuevas en02ca31bd03dc1626bc9f0c610405b8a673c0fe07 y D822: [análisis de resultados brutos](mediciones-ejecutadas.md). No confundir este plan con aceptación. [Resultados ejecutados](reporte-verificacion.md) y [comandos](guia-demostracion.md) separados del plan.

## Escenarios

| ID | Estímulo / entorno y respuesta | Medida / protocolo | Evidencia actual y faltante |
| --- | --- | --- | --- |
| EQ-01 | Consumidores consultan QR publicado bajo concurrencia ficticia; solo DTO aprobado. API, PostgreSQL y Redis dedicados. | Propuesta: p95 ≤2 s y <1 % 5xx, 100 VU durante 10 min. Medir 200 correctos, 429, errores negocio/transporte/5xx, latencia y recursos; comparar caché. | SQL/Redis reales y k6 ejecutados en runner: smoke1VU correcto,10VU falló88 %429/0 5xx, paró antes de100 VU / 10 min y2000. En5fd el screening separado sí alcanzó2.000 VU sin429/5xx; meseta de60 s, sin cerrar100 VU / 10 min. [resultados5fd](resultados-capacidad.md). EQ-01 no cerrado. |
| EQ-02 | Recolector pierde red, confirma localmente y recupera conexión. | 100 % de registros de prueba una sola vez; 50 pendientes ≤60 s con conexión estable documentada. IDs/hashes y conteos independientes antes/después; diferenciar confirmación local y ACK remoto. | Android previo C/D en PR14; servidor HTTP/PGR real50/50 ACK en0,255371s (`02ca31b`) / 0,266746s (`5fd294c`) y5 replays sin duplicar. Cola RAM, no valida lote Android50/SQLite. En el corte histórico `02ca31b` 24 h y energía figuraban pendientes; posteriormente **D11 (24 h físico) fue aprobado** con 33,01 h en [d11-android-24h.json](evidence/d11-android-24h.json), mientras D12 (energía) y lote Android 50 siguen pendientes. |
| EQ-03 | Operación crítica durante ventana de servicio; caída no confirma escritura inexistente. | Propuesta mensual ≥99,5 %. Acordar endpoints/calendario/sondeo; disponibilidad = tiempo disponible / tiempo elegible; conservar intervalos y faltantes de monitoreo. | Sin ventana mensual ni resultado calculable. Reinicio/rollback de tests no demuestra disponibilidad mensual. |
| EQ-04 | Anónimo o actor sin permiso intenta operación; datos internos no salen por QR. | Propuesta 100 % de negativos rechazados y cero campos sensibles del conjunto revisado. Matriz siguiente; contar casos ejecutados/rechazados, nunca usar total de tests como denominador. | Jest100/82,66 % en5fd294c;15 denegaciones SEC-01–07 ejecutadas por HTTP/PostgreSQL en CI. SEC-08 real se verifica aparte en laboratorio; no se usa el total Jest como denominador. |
| EQ-05 | Alteración de hechos cerrados, replay y carreras. | 100 % intentos cerrados del conjunto rechazados; 100 % comandos críticos exitosos con auditoría definida. Comparar cosecha/prelote/recibo/audit y movimientos por separado; inducir fallo de escritura y exigir rollback. | Jest prueba intención/masa y persistencia real con rollback por fallo de audit en CI; suites reales `api`, `intake`, `quality`, `logistics-sql/rollback`, `harvest-sync` existentes. Contención y reejecución reales pendientes. |
| EQ-06 | Cambio de regla localizado, sin infraestructura en dominio. | Diff por responsabilidad, regresiones aprobadas y revisión de imports. Registrar archivos/razón y límites del chequeo. | Preparación sin cambios en reglas; Jest/node:test/check aprobados. No se simuló un cambio agrícola ni se mide costo futuro de mantenimiento. |
| EQ-07 | Reporte analítico concurrente con transacciones; cargas separadas. | Propuesta p95 ≤3 s y sin incremento de errores sobre umbral a acordar. Dataset/grano/indicadores y baseline transaccional antes de comparar. | **ETL/Datamart no demostrado.** ROP-01 conserva utilidad operativa, pero no sustituye este escenario. Pendiente de alcance docente/implementación. |

## Matriz negativa EQ-04 para laboratorio

| Caso | Entrada / acción | Resultado esperado | Resultado nuevo |
| --- | --- | --- | --- |
| SEC-01 | GET protegido sin cookie | 401, sin filas | **1/1 HTTP aprobado**,5fd294c |
| SEC-02 | Sesión expirada/inactiva/logout | 401 | **3/3 HTTP aprobados**, estado de sesión solo en DB efímera |
| SEC-03 | Collector crea productor; admin captura cosecha | 403 en cada caso | **2/2 HTTP aprobados**, sin audit/efecto nuevo |
| SEC-04 | Captura con origen ajeno/sin asignación; replay de otro actor | 404 para origen no autorizado;409 identidad ajena dentro de misma organización | **4/4 HTTP aprobados**; error genérico sin contenido del recibo. UUID sync tiene ámbito de organización, no unicidad global. |
| SEC-05 | Actor solicita reporte de centro sin concesión | 403 CENTER_FORBIDDEN | **1/1 HTTP aprobado** |
| SEC-06 | Revocación de origen antes de replay cosecha | 404 y ningún hecho/audit nuevo | **1/1 HTTP aprobado**, conteos independientes sin incremento tras rechazo |
| SEC-07 | Escritura con CSRF ausente/ajeno u Origin no permitido | 403 | **3/3 HTTP aprobados**, productor no persistido |
| SEC-08 | Caché contiene campo privado, hash ajeno o JSON corrupto | Solo DTO aprobado desde snapshot | **3/3 Redis+HTTP reales aprobadas en5fd**: DTO aprobado y clave reparada |

SEC-01–07: **15/15 denegaciones HTTP del conjunto definido**,5fd294c; no cobertura exhaustiva de permisos del producto. SEC-08 tiene tres variantes distintas de contaminación, cuyo éxito es200 con DTO aprobado/reparación de clave, no rechazo de autenticación. Redis+HTTP real5fd confirmó3/3 variantes, aparte de15/15 denegaciones; recuperación del mismo adaptador también comprobada. [resultados5fd](resultados-capacidad.md). [Prueba concreta](../../tests/jest/http-security.test.js), [manifiesto](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/verification-ci.json).

## PostgreSQL: análisis de código y medición prevista

`server/db.js` usa pool `max:10`; eso limita conexiones de una instancia, no demuestra capacidad de servicio. Transacciones incluyen auditoría y locks. `publicationRepository.publicGate` consulta `public_id` (UNIQUE, migración005) con `FOR SHARE` incluso con caché caliente. `snapshot` añade contenido para ID/versión publicada; podría aprovechar el mismo índice. La presencia del índice no demuestra que el plan lo utilice, ni evita espera por un retiro concurrente.

ROP-01 filtra por organización/centro, rango `departed_at`, estado/lote opcionales y cursor `(departed_at,id)`; pagina `limit+1`. El índice existente de despachos ordena `(organization_id,center_id,id)`; **hipótesis**, no cambio aplicado: evaluar si `(organization_id,center_id,departed_at,id)` reduce lectura/sort en cardinalidad significativa. No quitar filtros de ámbito, triggers, locks ni límites de ventana para mejorar una gráfica.

[analyze-postgres.js](../../scripts/sprint02/analyze-postgres.js) captura SQL de repositorios reales y ejecuta tres `EXPLAIN (ANALYZE, BUFFERS, SETTINGS, FORMAT JSON)`: guard público, snapshot y página ROP. Guarda versión, índices, cardinalidad y muestra de conexiones/esperas. Exige marcador y base dedicada; timeouts de sentencia5s/lock1s. `FOR SHARE` necesita transacción escribible, pero las consultas explicadas son SELECT. El plan realmente ejecuta SQL: nunca apuntarlo a la base del ensayo. [Referencia PostgreSQL 18](https://www.postgresql.org/docs/18/using-explain.html).

Dataset ejecutado:100 publicaciones generadas con servicios reales más4 despachos del fixture ROP; puramente ficticio, **no representativo de producción**. Queda repetir en bases independientes con escala mayor y recursos comprobados; más publicaciones no convierte 4 despachos en una prueba representativa de analítica. Definir escala y distribución ROP mayor antes de extrapolar. Tras cargar, actualizar estadísticas únicamente en el laboratorio; registrar el comando. La comparación antes/después de cualquier índice requiere mismos datos, parámetros, hardware, cachés y al menos cinco repeticiones; ningún índice nuevo se propone como optimización probada.

Leer del plan: estimadas/reales, loops, filas descartadas, scan/sort, buffers hit/read, temporales, planificación y ejecución. Acompañar con CPU/RAM/disco, latencias y conexiones durante concurrencia; la muestra puntual del script no mide contención sostenida. Tomar `pg_stat_activity`, `pg_locks`/`pg_blocking_pids` y deltas de `pg_stat_database` sin resetear estadísticas compartidas. No publicar consultas/valores fuera de datos ficticios. Planes/tiempos ejecutados en [mediciones](mediciones-ejecutadas.md); no se probó mejora por índices ni contención sostenida.

## Redis: protocolo reproducible y límites

[compare-cache.js](../../scripts/sprint02/compare-cache.js) usa caso de uso, repositorio PostgreSQL y adaptador Redis reales; 50 lecturas secuenciales por condición, mismo lote. Cuenta gate/snapshot/SQL y hit/miss/error de GET, conserva muestras y p95. SQL cuenta SELECT del repositorio, no BEGIN/COMMIT. Excluye HTTP y latencia de red del cliente final.

| Condición | Preparación | Comprobación esperada, no resultado medido |
| --- | --- | --- |
| none | `noCache`, sin Redis | 50 guard + 50 snapshots, mismo DTO |
| cold | Borrar **solo** clave del lote antes de cada lectura | 50 miss y 50 snapshots; no usar FLUSHALL. Frío significa clave Redis ausente, no PostgreSQL/disco frío. |
| warm | Redis disponible, una lectura previa fuera de muestra | 50 hits, 50 guard y 0 snapshots; no prometer cero consultas DB. |
| degraded | Detener exclusivamente Redis del Compose externo; confirmar PING fallido | 50 errores GET y 50 snapshots; caída real de ese Redis, no doble ni sustitución por noCache. |

Las aserciones bloquean etiquetar caliente/degradado si no se cumplen sus contadores. El script no detiene servicios; la guía restringe ese paso al host independiente. Reanudar Redis y repetir warm para recuperación, archivando resultados anteriores. Medir además TTL, memoria/evicciones y retirada con invalidación fallida mediante la suite Redis/SQL existente. No extrapolar 50 lecturas a disponibilidad. Las cuatro condiciones reales ya se ejecutaron con resultados y límites en [mediciones](mediciones-ejecutadas.md). Recuperación funcional de mismo adaptador y lectura caliente posterior comprobadas en5fd ([resultados5fd](resultados-capacidad.md)). Comparación repetida/TTL/evicciones/estabilidad siguen pendientes.

## k6 progresivo hasta2.000 VU

El ensayo anterior conserva su función de control de abuso con una clave/IP. El [nuevo protocolo separado](capacidad-y-permisos.md) define lectores anónimos/orígenes TCP independientes y screening progresivo, con observación del servidor. Su meseta de60 s **no sustituye** el criterio previo100 VU / 10 min de este plan; no se declara EQ-01 cerrado por ese screening.

[qr-load.js](../../scripts/sprint02/qr-load.js) usa `ramping-vus` y una etapa elegida por ejecución. No inicia automáticamente todas. Solo acepta `http://127.0.0.1:3302` en otro host, ID ficticio y SHA explícitos. El generador y servicio quedan colocados; registrar esta interferencia, no confundir saturación del generador con saturación del backend. Para generación distribuida se requiere otro plan revisado, sin falsificar IP mediante cabeceras ni desactivar seguridad. [Documentación k6](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/ramping-vus/).

| Orden / selector | VU objetivo | Rampa | Meseta | Bajada y reposo |
| --- | ---: | --- | --- | --- |
| smoke | 1 | 5 s | 10 s | 30 s + 30 s |
| 10 | 10 | 30 s | 2 min | 30 s + 30 s |
| 50 | 50 | 30 s | 2 min | 30 s + 30 s |
| 100 | 100 | 30 s | **10 min** | 30 s + 30 s |
| 250 | 250 | 30 s | 2 min | 30 s + 30 s |
| 500 | 500 | 30 s | 2 min | 30 s + 30 s |
| 1000 | 1.000 | 30 s | 2 min | 30 s + 30 s |
| 2000 | 2.000 | 30 s | 2 min | 30 s + 30 s |

Una iteración por VU duerme1s además del tiempo HTTP. VU no equivale a requests/s. Entre ejecuciones esperar ≥60s para recuperar ventana del limitador; revisar resultados y recursos antes de avanzar. `qr_5xx` divide 5xx/total peticiones; `qr_429` registra limitados sin hacerlos éxito; `qr_business_errors` otros4xx; `http_req_failed` conserva fallos/transporte; `qr_success_ms` mide solo200 con forma pública esperada, evitando que denegaciones rápidas mejoren artificialmente p95. `qr_correct=1` es comprobación del fixture, no mínimo porcentual del PDF. Con muchos429 el ensayo falla la corrección de respuestas, aunque no haya5xx.

**Limitación conocida:** producción mantiene60 consultas/min/IP en `publication-http.js`. Un generador loopback único produjo realmente1320/1500 respuestas429 a10VU, exit99; límite observado, no hipotético. No desactivar rate limit ni alterar negocio. Si aparecen429, registrar capacidad del acceso limitado y detener escalada como evidencia inconclusa de capacidad de negocio. Para alcanzar2.000 VU con tráfico admitido hará falta acordar topología/usuarios/IP legítimos en otro laboratorio y ampliar el plan, conservando controles.

Parada automática durante etapa: tasa5xx≥1 % después de10s; timeout HTTP5s. El orquestador evalúa entre etapas cualquier5xx/429/respuesta incorrecta, falta de muestras/generador, CPUhost>70 %, memoria disponible<20 %, CPUgenerador normalizada>70 % o memoria>80 % y no avanza. Se observó parada por429. Parada manual de seguridad propuesta: generador CPU>70 %, servicio/DB CPU>80 % por30s, memoria>80 %, swap/OOM, conexiones sostenidas>80 % del máximo, bloqueos>1s, errores de integridad, disco<20 % libre o interferencia con otros trabajos. Registrar límite concreto y etapa alcanzada; estos son límites operativos del ensayo, no requisitos del PDF. Guardar código de salida, versión k6, sistema/CPU/RAM, imágenes/digests, cardinalidades, configuración, muestras, inicio/fin, SHA y fallo. No continuar por obtener un resumen verde.

---

## Resultados brutos de validación local `478a051` (25/11/2026 — Docker Compose `localhost:3000`)

### Resumen de estado EQ-01 a EQ-07 en corte `478a051`

| ID | Escenario | Estado en `478a051` + CI `5fd294c` | Evidencia concreta y límites declarados |
| --- | --- | --- | --- |
| **EQ-01** | Rendimiento consulta QR pública | **Parcial (límite rate-limit observado en laptop; screening 2.000 VU en CI)** | Local [qr-performance.js](../../tests/k6/qr-performance.js) (`k6 v2.4.0`): `smoke` (1 VU) 30/30 HTTP 200, `p95 = 24,44 ms`, `0 % 5xx`; `stepped` (`1→10→50→100 VU`) 4.802 peticiones, 60 HTTP 200 (`p95 = 25,02 ms`), 4.742 HTTP 429 (98,75 %) por límite `60 req/min/IP`, `0 % 5xx`. En CI `5fd294c` con 2.000 IPs TCP reales alcanzó 2.000 VU (60 s, 33.987 HTTP 200, `p95 = 2,266 ms`, 0 429/5xx). **Pendiente:** meseta sostenida `100 VU / 10 min` y pruebas productivas con NAT/TLS/proxy. |
| **EQ-02** | Persistencia offline móvil y sincronización | **Parcial (D11 24 h aprobado; D12 y lote Android 50 pendientes)** | Ensayo físico real en HONOR (`boot=16`) en [d11-android-24h.json](evidence/d11-android-24h.json): `33,01 h` transcurridas (`118.829.010 ms ≥ 24 h`), bloqueo `needsLogin` conservando SQLite intacto (31 confirmadas + 1 borrador) y reactivación online con sincronización única (`31→32`, 1 intento). Servidor `sync50` en CI: 50/50 ACK en `0,255 s` (`02ca31b`) / `0,267 s` (`5fd294c`). **Pendiente:** corte abrupto de energía D12 y lote de 50 capturas en SQLite Android real. |
| **EQ-03** | Disponibilidad de operación crítica | **Pendiente de ventana mensual** | Ventana local verificada: contenedores Docker `db` (`postgres:18`), `redis` (`redis:8-alpine`) y `app` (`Node 24`) en estado `healthy` y `GET /health` → `HTTP 200 {"status":"ok"}`; degradación controlada de Redis respaldada en [redis-cache-benchmark.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/redis-cache-benchmark.json) (30/30 fallback limpio) y recuperación de caída en CI `5fd294c` (`cache-recovery.json`). **Pendiente:** monitoreo continuo mensual para acreditar SLA `≥ 99,5 %`. |
| **EQ-04** | Seguridad, RBAC y privacidad QR | **Validado en el conjunto definido** | E2E local [e2e-5steps-localhost.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/e2e-5steps-localhost.json): 401 sin cookie, 403 (`FORBIDDEN`, `CENTER_FORBIDDEN`), 404 ocultando recurso sin concesión y tras retiro QR, DTO público estricto `["lotCode","stages"]` sin fuga de campos privados (`evidence`, `plate`, `driverName`). CI `5fd294c`: 15/15 denegaciones SEC-01–07 + 3/3 saneamiento de caché contaminada SEC-08. |
| **EQ-05** | Integridad transaccional y no alteración | **Validado en pruebas de persistencia y E2E** | Rollback atómico en PostgreSQL/PGlite probado en [persisted-business.test.js](../../tests/jest/persisted-business.test.js) (fallo inyectado en auditoría revierte escritura); entrega logística E2E demostró conservación exacta `A=H+T+E` (`37.125 kg`) y replay idempotente `HTTP 200` sin doble descuento; pre-lote duplicado con carga distinta rechazado `409 IDEMPOTENCY_CONFLICT`. |
| **EQ-06** | Mantenibilidad y límites arquitectónicos | **Validado sin regresiones** | `npm run check` **OK** (0 imports de infraestructura en `*domain.js`, 0 imports cruzados, OpenAPI 3.1 válido con 40 paths, enlaces locales válidos); `node:test` **60/60**; Jest **83/83 local (71,47 % líneas)** y **100/100 CI (82,66 % líneas)**; cliente móvil Flutter `flutter analyze lib test` (0 hallazgos) y `flutter test` **39/39** (`24/24` el 05/12 + `15` pruebas de seguridad Release en Fases 10 y 12; la compilación debug local no cuenta con artefacto JSON dedicado en `evidence/`). |
| **EQ-07** | Analítica concurrente (ETL / Datamart) | **Pendiente (fuera de alcance implementado)** | El sistema implementa únicamente la consulta operativa parametrizada **ROP-01** (`GET /api/v1/reports/shipments`, paginación por cursor UTC). La arquitectura ETL y el Datamart analítico separado permanecen **Pendientes** conforme a los límites explícitos del Sprint 2. |

### PostgreSQL 18: `EXPLAIN (ANALYZE, BUFFERS)` local (`478a051`)

Fuente bruta completa: [postgres-explain-local.txt](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/postgres-explain-local.txt).

| Consulta / Base de datos | Operador / Índice utilizado | Planning / Execution (ms) | Buffers (`shared hit / read`) | Observación técnica |
| --- | --- | ---: | ---: | --- |
| `publication.lots` (`publicGate FOR SHARE`) — `trazabilidad` | `LockRows → Index Scan` (`lots_public_id_key`) | `0,343 / 0,058` | `3 hit / 0 read` | Usa índice `UNIQUE(public_id)` con bloqueo compartido ligero (`1` búsqueda de índice). |
| `publication.lots` (`snapshot`) — `trazabilidad` | `Index Scan` (`lots_public_id_key`) | `0,245 / 0,035` | `2 hit / 0 read` | Lectura puntual por `public_id` + filtro `version=1 AND state='published'`. |
| `traceability.lots` + `contributions` — `inventory_demo_20261118_151800` | `GroupAggregate → Sort (25kB) → Nested Loop (Seq Scan)` | `10,241 / 1,810` | `4 hit / 2 read` | Cardinalidad mínima (2 lotes, 4 contribuciones); el optimizador elige `Seq Scan` por costo inferior a índice; buffers fríos en primera lectura (`read=2`). |
| `inventory.entries` + `movements` — `inventory_demo_20261118_151800` | `GroupAggregate → Sort (25kB) → Nested Loop (Seq Scan)` | `9,303 / 2,252` | `6 hit / 2 read` | Cardinalidad mínima (1 entrada, 4 movimientos); índices `inventory_entries_center` e `inventory_movements_entry` presentes para volúmenes mayores. |
| `logistics.shipments` + `inventory.entries` (ROP-01) — `trazabilidad` | `Limit → Sort (25kB) → Nested Loop` (`Index Scan logistics_shipments_center` + `Index Scan entries_id_organization_id_center_id_key`) | `0,768 / 0,091` | `16 hit / 0 read` | Usa ambos índices compuestos; ordenamiento en memoria (`25 kB`). Hipótesis futura: índice `(organization_id, center_id, departed_at, id)` para alta cardinalidad. |

### Caché Redis (`server/adapters/public-cache.js`) — 30 lecturas por modo + degradación en vivo

Fuente bruta: [redis-cache-benchmark.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/redis-cache-benchmark.json) (lote `9aa2f528-ee5c-4c7e-bc1e-28a2beb9704e`, clave `public:lot:v1:9aa2f528-ee5c-4c7e-bc1e-28a2beb9704e:1`).

| Condición (30 lecturas) | Mín (ms) | Mediana p50 (ms) | Promedio (ms) | p95 (ms) | Máx (ms) | Consultas SQL | GET (`hits / misses / errors`) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **Redis frío (miss)** | `4,534` | `5,809` | `6,866` | `6,490` | `40,006` | `60` (`30` gate + `30` snapshot) | `0 / 30 / 0` (`30` SET) |
| **Redis caliente (hit)** | `4,068` | `5,102` | `5,413` | `6,477` | `14,186` | **`30`** (`30` gate + **`0`** snapshot) | **`30 / 0 / 0`** (`0` SET) |
| **Adaptador `noCache` (LSP)** | `4,260` | `5,009` | `5,023` | `5,649` | `5,677` | `60` (`30` gate + `30` snapshot) | `0 / 30 / 0` |
| **Degradado (Redis inaccesible)** | `4,464` | `5,132` | `5,411` | `6,176` | `12,728` | `60` (`30` gate + `30` snapshot) | `0 / 0 / 30` (fallback limpio) |

- **Reducción de carga SQL verificada**: con caché caliente se elimina el **100 % de las lecturas `snapshot`** (`60 → 30` consultas SQL), conservando el `publicGate FOR SHARE` obligatorio para garantizar que un retiro prevalezca sobre caché.
- **Degradación y recuperación Redis:** la prueba local con Redis inaccesible está registrada en `redis-cache-benchmark.json` (30/30 fallback limpio a PostgreSQL); la detención/arranque real del contenedor `repo-inventario-redis-1` observada en sesión local no cuenta con archivo JSON dedicado en `evidence/478a051.../`; la evidencia automatizada serializada de caída/recuperación Redis vive en CI `5fd294c` (`cache-recovery.json`).

### Pruebas de carga `k6` locales (`tests/k6/qr-performance.js`, `k6 v2.4.0`)

Fuentes brutas: [k6-smoke-local.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/k6-smoke-local.json) y [k6-stepped-local.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/k6-stepped-local.json).

| Corrida | VUs objetivo | Peticiones totales | HTTP 200 válidos | HTTP 429 (rate-limit) | HTTP 5xx | Throughput total (req/s) | Latencia p95 solo 200 (`qr_success_ms`) | Latencia p99 solo 200 | Exit code |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `smoke` (20 s) | `1 VU` | `30` | `30` (`100 %`) | `0` (`0 %`) | `0` (`0 %`) | `1,46` | **`24,44 ms`** | `25,77 ms` | `0` |
| `stepped` (60 s) | `1 → 10 → 50 → 100 VU` | `4.802` | `60` (`1,25 %`) | `4.742` (`98,75 %`) | `0` (`0 %`) | `79,47` | **`25,02 ms`** | `28,47 ms` | `0` |

- **Análisis riguroso de saturación y rate limiting**: desde una sola IP de loopback en la laptop, el limitador de producción (`60 req/min/IP` en `server/publication-http.js`) actúa exactamente a partir de la petición `#61` durante la rampa hacia `10 VU`. Hasta `100 VU` concurrentes (4.802 peticiones en 60 s, 0 iteraciones interrumpidas) el servidor mantuvo **`0 %` de errores HTTP 5xx** y latencia **`p95 = 25,02 ms`** en las respuestas HTTP 200 admitidas (muy por debajo del umbral propuesto de `2.000 ms`). No se inflan resultados a `2.000 VU` en esta laptop; el screening multi-IP de `2.000 VU` se documenta por separado en [resultados5fd](resultados-capacidad.md).
