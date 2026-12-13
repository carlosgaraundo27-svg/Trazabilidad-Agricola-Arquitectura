# FASE 36 — Validación sostenida EQ-01 de rendimiento del endpoint público QR

- **Proyecto:** TRAZA — Trazabilidad Agrícola
- **Repositorio oficial:** `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`
- **Pull Request:** `#26` (`https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/26`) — **`closed / merged`**
- **Rama integrada:** `feat/sprint03-fase36-eq01-sustained`
- **Base previa `main`:** `218503dd1412334820a50453b3b5777e475e5bb6`
- **Commit de código medido (EQ-01):** `6d6fcd426672d9ea174aa97e51b3359e388086e3` (run CI `49120173203`, **7/7 `success`**)
- **HEAD final del PR #26:** `7a9336868e10a52686d231147b16d2d1b8a2cb9a` (run CI `49124227429`, **7/7 `success`**, SonarCloud PR #26 `OK` `88,8 %`)
- **Merge commit en `main`:** `ba08111442a3d473e7cede2aa48cc0a47aa74329` (workflow post-merge `49127204327`, documentado por separado en [ENTREGA_FINAL_SPRINT03.md](ENTREGA_FINAL_SPRINT03.md))
- **Job de laboratorio medido (`6d6fcd4`):** `151099446718` (`laboratory / laboratory`, duración `1.059 s`)
- **Fecha de ejecución medida:** `2026-12-13` (`14:21:21Z` – `14:32:11Z`)

---

## 1. Escenario EQ-01

Validar el comportamiento sostenido del endpoint público de consulta de trazabilidad QR:

```http
GET /api/public/v1/lots/:publicId
```

bajo una carga concurrente sostenida de **100 usuarios virtuales (VU) durante 10 minutos continuos** en un laboratorio aislado y reproducible, conservando intactas todas las reglas de seguridad productivas (`express-rate-limit` a `60 req/min/IP`, `trust proxy = false`, `publicGate FOR SHARE` en PostgreSQL 18, caché opcional Redis 8, y contrato DTO público estricto sin exposición de campos privados ni coordenadas exactas).

---

## 2. Objetivos medibles

| Métrica | Criterio propuesto EQ-01 | Estado en `6d6fcd4` |
| --- | --- | --- |
| Usuarios virtuales concurrentes | `100 VU` activos | **Cumplido (`vus_max = 100`, `distinctVUs = 100`)** |
| Duración de meseta sostenida | `10 minutos` (`600 s`) | **Cumplido (`649,655 s` totales: `30s + 600s + 15s + 5s`)** |
| Latencia P95 de respuestas HTTP 200 válidas | `≤ 2.000 ms` | **Cumplido (`249,999 ms`)** |
| Tasa de respuestas HTTP 5xx | `< 1 %` | **Cumplido (`0 / 12.341 = 0,00 %`)** |
| Integridad de DTO público | `100 %` DTO válido, `0` campos privados | **Cumplido (`12.341 / 12.341`)** |
| Distribución de identidades y rate limit | `100` claves/IP distintas, `1` clave por VU, `trust proxy = false`, sin modificar política `60 req/min/IP` | **Cumplido (`100` claves `127.16.0.1–127.16.0.100`, `0` HTTP 429)** |
| Recursos y estabilidad | Muestreo cada `3 s` dentro de presupuestos, sin interrupciones no explicadas | **Cumplido (`216` muestras, `exit 0`, `0` errores de transporte/negocio)** |

---

## 3. Arquitectura del laboratorio

El ensayo se ejecutó exclusivamente en un runner alojado de GitHub Actions (`ubuntu-latest`), completamente aislado del host del propietario y de los contenedores persistentes locales:

- **Orquestador:** [scripts/sprint02/run-lab.js](../../scripts/sprint02/run-lab.js) con guarda obligatoria `GITHUB_ACTIONS=true` y `RUNNER_ENVIRONMENT=github-hosted`.
- **Observador de servidor sin alterar políticas:** [scripts/sprint02/observe-server.js](../../scripts/sprint02/observe-server.js), que importa [server/main.js](../../server/main.js) en `127.0.0.1:3302` y registra por cada solicitud `/api/public/v1/lots/*` los campos `req.ip`, `socket.remoteAddress`, `ipKeyGenerator(req.ip)`, `trust proxy`, `X-Sprint02-VU` y código HTTP.
- **Base de datos y caché efímeros dedicados:** [scripts/sprint02/compose.yaml](../../scripts/sprint02/compose.yaml) (`postgres:18` en `127.0.0.1:55442`, base `sprint02_lab` con marcador sintético `synthetic-sprint02-only`, y `redis:8-alpine` en `127.0.0.1:56382` con `maxmemory 64mb`, `allkeys-lru`, sin persistencia).
- **Dataset ficticio:** `100` lotes publicados sintéticos (`VV-DEMO-001`, 2 etapas `harvest` y `consolidation`) generados por `prepare-lab.js` más estadísticas actualizadas (`ANALYZE`).
- **Generador de carga:** contenedor `grafana/k6:latest` con `--network host` y `--ulimit nofile=8192:8192`, ejecutando [scripts/sprint02/qr-load.js](../../scripts/sprint02/qr-load.js).
- **Política y evaluación:** [scripts/sprint02/measurement-policy.js](../../scripts/sprint02/measurement-policy.js) (`EQ01_CONFIG`, `validateEq01Preflight`, `summarizeResourceFrames`, `evaluateEq01`).
- **Timeout del workflow:** [.github/workflows/sprint02-measurements.yml](../../.github/workflows/sprint02-measurements.yml) ajustado de `40` a `50` minutos (`~19 min` laboratorio base + `~11 min` meseta EQ-01 = `~30 min`, margen operativo `~20 min`, sin acortar la meseta).

---

## 4. Configuración de carga (`profile = eq01`)

| Parámetro | Valor configurado |
| --- | --- |
| Perfil / etapa | `eq01` / `100` (`stage = "100"`, obligatorio fail-closed) |
| Ejecutor k6 | `ramping-vus` (`startVUs = 0`, `gracefulRampDown = 5s`) |
| Rampa inicial | `30 s` (`0 → 100 VU`) |
| Meseta sostenida | **`10 m` (`600 s` exactos a `100 VU`)** |
| Bajada controlada | `15 s` (`100 → 0 VU`) |
| Reposo final | `5 s` (`0 VU`) |
| Duración programada total | `650 s` (`10 min 50 s`) |
| Pausa por VU (`sleep`) | `5 s` (~`12 req/min/VU` vs límite intacto `60 req/min/IP`) |
| Identificadores públicos rotados | `100` UUIDs sintéticos (`(__VU - 1 + __ITER) % 100`) |
| Timeout HTTP por petición | `5 s`, `redirects: 0` |
| Corte automático k6 | `qr_5xx: rate < 0.01` (`abortOnFail: true`, `delayAbortEval: 10s`), `qr_correct: rate == 1`, `qr_success_ms: p(95) <= 2000` |

---

## 5. Método de distribución de identidades

- Se utilizaron **100 orígenes IPv4 TCP reales** de laboratorio mediante `k6 run --local-ips 127.16.0.1-127.16.0.100`, sin enviar `X-Forwarded-For` y manteniendo `trust proxy = false` en Express.
- Evidencia directa del testigo de servidor [traffic-eq01-100.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/traffic-eq01-100.json):
  - `requests`: `12.341`
  - `distinctVUs`: `100`
  - `distinctKeys`: `100` (`127.16.0.1` a `127.16.0.100`)
  - `oneKeyPerVU`: `true`
  - `socketMatchesIp`: `true` (`req.ip === req.socket.remoteAddress` en las 12.341 solicitudes)
  - `trustProxyFalse`: `true`
  - Distribución por IP: mínimo `119` solicitudes/IP, máximo `128` solicitudes/IP, promedio `123,41` solicitudes/IP (~`12,3 req/min/IP`, con amplio margen frente al límite real de `60 req/min/IP`).

---

## 6. Versiones y digests de herramientas e imágenes

Fuente: [run.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/run.json).

| Componente | Versión / Identificación exacta |
| --- | --- |
| Runner / Host | `Linux 7.0.0-1020-azure` · `AMD EPYC 9V74 80-Core Processor` · `4 vCPU` · `16.759.422.976 B` RAM (`15,61 GiB`) · `CLK_TCK = 100` |
| Node.js | `v24.22.3` |
| k6 | `k6 v2.4.0 (commit/dd9395906d, go1.27.3, linux/amd64)` |
| PostgreSQL 18 | `postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` |
| Redis 8 | `redis@sha256:7c001f908c1ff6b7cb87fabf75dce17abea4de0f4a4a1e26d94a43a7c2a4ddb2` |
| Grafana k6 | `grafana/k6@sha256:3d8e5c7f1d53ec59408c2ffbd9943602a0985ffcbd4a2430ec00f3ffca89796e` |

---

## 7. Resultados verificados de EQ-01 (`6d6fcd4`)

Fuentes brutas preservadas: [eq01-summary.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/eq01-summary.json), [k6-eq01-100.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/k6-eq01-100.json) y [k6-eq01-100.txt](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/k6-eq01-100.txt).

- **Preflight (`validateEq01Preflight`):** `ok = true`, `failures = []`, `uniquePublicIds = 100` (memoria, disco, PostgreSQL 18, Redis 8, `/health` y 4 vCPU verificados antes de iniciar).
- **Ventana real ejecutada:** `2026-12-13T14:21:21.573Z` → `2026-12-13T14:32:11.228Z` (**`649,655 s`**).
- **Código de salida k6:** `0`.
- **Veredicto `evaluateEq01`:** **`APROBADO`** (`7/7` criterios cumplidos, `failedCriteria = []`).

---

## 8. Tablas de métricas observadas

### 8.1 Desglose de respuestas HTTP y errores

| Métrica | Cantidad | Porcentaje / Tasa | Criterio |
| --- | ---: | ---: | --- |
| Peticiones totales (`http_reqs`) | `12.341` | `100,00 %` | — |
| Respuestas **HTTP 200** (`qr_200`) | `12.341` | `100,00 %` | — |
| **DTO público válido** sin campos privados (`qr_correct`) | `12.341` | `100,00 %` | `100 %` de los 200 |
| Respuestas **HTTP 429** (`qr_429`) | `0` | `0,00 %` | Registrado aparte |
| Errores de negocio otros 4xx (`qr_business_errors`) | `0` | `0,00 %` | `0` |
| Errores de transporte / timeout (`qr_transport_errors` / `http_req_failed`) | `0` | `0,00 %` | `0` |
| Respuestas **HTTP 5xx** (`qr_5xx`) | `0` | **`0,00 %`** | **`< 1 %`** |
| VU máximos activos (`vus_max`) | `100` | — | `100 VU` |
| Throughput promedio etapa completa (`http_reqs.rate`) | `19,003 req/s` | — | Informativo |
| Volumen transferido (`data_received` / `data_sent`) | `15,06 MiB` / `1,69 MiB` | `24,32 KB/s` / `2,73 KB/s` | Informativo |

### 8.2 Distribución de latencias de respuestas HTTP 200 válidas (`qr_success_ms`)

| Percentil / Estadístico | Latencia observada (`ms`) | Referencia frente a límite P95 (`2.000 ms`) |
| --- | ---: | --- |
| Mínimo (`min`) | `1,044 ms` | — |
| Mediana **P50** (`p(50)` / `med`) | **`3,967 ms`** | `0,20 %` del presupuesto |
| Promedio (`avg`) | `68,070 ms` | `3,40 %` del presupuesto |
| **P95** (`p(95)`) | **`249,999 ms`** | **`12,50 %` del presupuesto (`≤ 2.000 ms` APROBADO)** |
| **P99** (`p(99)`) | **`1.565,530 ms`** | `78,28 %` del presupuesto |
| Máximo puntual (`max`) | `2.775,028 ms` | Pico aislado de cola (< 1 % de las solicitudes) |

---

## 9. Recursos observados durante EQ-01 (`216` muestras cada `3 s`)

Fuente: `eq01-summary.json` (extraído de las `216` muestras tomadas durante la ventana exacta de EQ-01).

| Recurso | Valor observado en EQ-01 | Presupuesto de parada | Estado |
| --- | ---: | --- | --- |
| Muestras de recursos / muestras del generador k6 | `216` / `216` | `> 0` | OK |
| CPU máxima del host | **`4,978 %`** | `≤ 70 %` | Holgado |
| CPU máxima de la aplicación Node.js (% de 1 núcleo) | **`5,478 %`** | `≤ 80 %` | Holgado |
| Memoria RSS máxima de la aplicación (`VmRSS`) | **`224.104 KiB` (`218,85 MiB`)** | — | Estable |
| Memoria disponible mínima del host | **`15.363.796.992 B` (`14,31 GiB` / `91,67 %`)** | `≥ 20 %` libre | Holgado |
| Disco disponible mínimo del host | **`91.824.840.704 B` (`85,52 GiB`)** | `≥ 20 %` libre | Holgado |
| CPU máxima del generador k6 (suma / normalizada 4 vCPU) | `5,38 %` / **`1,345 %`** | `≤ 70 %` norm. | Holgado |
| RAM máxima del generador k6 | **`59,98 MiB` (`0,38 %`)** | `≤ 80 %` | Holgado |

---

## 10. Errores, incidencias observadas y limitaciones

1. **Incidencia transparente en `capacity/smoke` durante run `49120173203`:** antes de EQ-01, la etapa `capacity/smoke` (`5` peticiones totales inmediatamente tras `abuse/10`) registró un pico aislado `p95 = 2.926,80 ms` (`exit 99`, `stopReason = latency_budget`), por lo que la guarda del orquestador detuvo el screening corto `capacity` en `smoke` (`capacityStatus = stopped_with_observed_limit`). A continuación, la ejecución dedicada de **EQ-01 (`100 VU / 10 min`)** completó sus `12.341` peticiones con `p95 = 249,999 ms`, `0` errores y `exit 0`. Se reporta fielmente sin ocultar el evento ni repetir artificialmente la corrida.
2. **Cola puntual `max = 2.775,028 ms` y `p99 = 1.565,530 ms`:** aunque `p50 = 3,967 ms` y `p95 = 249,999 ms` están muy por debajo de `2.000 ms`, existen picos puntuales en la cola superior (atribuibles a compartición de CPU/I/O en runner virtualizado, GC de Node.js con `NODE_V8_COVERAGE` activo y el observador por respuesta en `observe-server.js`).
3. **Incidencia externa en run post-merge previo (`49117460168` en `main @ 218503d`):** al auditar el punto de partida se confirmó que 5 jobs (`verify`, `compose`, `jest`, `python`, `laboratory` en `1.139 s`) finalizaron en `success`, mientras `flutter` falló en `6,7 s` por error transitorio de red en Gradle (`Gradle threw an error while downloading artifacts from the network`), dejando `sonar` en `skipped`. En el nuevo PR #26 (`49120173203`), **los 7/7 jobs —incluido `flutter` y `sonar`— aprobaron**.
4. **Límites del entorno de laboratorio (no extrapolar a producción):**
   - Generador k6, servidor Node.js, PostgreSQL 18 y Redis 8 comparten el mismo runner Linux sobre loopback (`127.16.0.x → 127.0.0.1:3302`).
   - No incluye latencia WAN, red móvil, TLS real, proxy Nginx, NAT compartido real ni tráfico mixto de escrituras autenticadas.
   - Dataset sintético de `100` lotes con buffers calientes; no acredita capacidad máxima absoluta ni comportamiento en un VPS productivo real.

---

## 11. Comparación con el screening previo de 2.000 VU (`5fd294c`)

Los resultados históricos del screening de `2.000 VU` en [docs/06-sprint02/resultados-capacidad.md](../06-sprint02/resultados-capacidad.md) (`5fd294c`, run `44815768255`) se conservan íntegros sin sobrescritura:

| Dimensión | Screening corto Sprint 2 (`5fd294c`, `capacity/2000`) | Validación sostenida Fase 36 (`6d6fcd4`, `eq01/100`) |
| --- | --- | --- |
| Objetivo | Screening de concurrencia alta en ráfaga corta | **Validación sostenida EQ-01 (`100 VU / 10 min`)** |
| VU concurrentes verificados | `2.000 VU` (`2.000` IPs `127.16.0.1–127.16.7.208`) | `100 VU` (`100` IPs `127.16.0.1–127.16.0.100`) |
| Duración de meseta | `60 s` (no cerraba el criterio de 10 min) | **`600 s` (`10 min` exactos; `649,655 s` totales)** |
| Peticiones / HTTP 200 válidos | `33.987` / `33.987` (`100 %`) | `12.341` / `12.341` (`100 %`) |
| HTTP 429 / HTTP 5xx | `0` / `0` | `0` / `0` |
| P95 / P99 respuestas 200 (`ms`) | `2,266 ms` / `5,253 ms` | `249,999 ms` / `1.565,530 ms` (P50 `3,967 ms`) |
| CPU host máx. / CPU app máx. | `17,944 %` / `21,425 %` | `4,978 %` / `5,478 %` |
| Conclusión sobre EQ-01 | Insuficiente por duración (`60 s`) | **Acredita los 7 criterios EQ-01 en laboratorio controlado** |

---

## 12. Evidencias preservadas y dictamen final

### Artefactos sanitizados preservados en el repositorio (`6d6fcd426672d9ea174aa97e51b3359e388086e3`)

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| [eq01-summary.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/eq01-summary.json) | `2.331` | `6E43BFB3162A1DAD63DB8AE65EFC430CDE069B26F079D245D158D2E586CDE739` |
| [k6-eq01-100.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/k6-eq01-100.json) | `7.241` | `37A114DB831DEF819681267976E6687CB214E30231954A15A17AAB4240F78BCB` |
| [k6-eq01-100.txt](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/k6-eq01-100.txt) | `81.064` | `558E91B72AC7A76524CEE717DD8BFDBD5D5BE358B932E64ED6F37EC04A03C4EE` |
| [traffic-eq01-100.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/traffic-eq01-100.json) | `2.922` | `77C166ACFC29CCB91E13AF3FA2B38D2A3AC6F77483DBE5787E73121ED52A452B` |
| [run.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/run.json) | `99.787` | `544DD8DD3EC6B2841B96B120FCAF2E0872100521D95FC446FB337DC359FDA9DC` |

### Dictamen final

**EQ-01: APROBADO EN LABORATORIO CONTROLADO (CI `49120173203`, SHA `6d6fcd426672d9ea174aa97e51b3359e388086e3`).**

Se acreditaron de forma verificable los 7 criterios exigidos: meseta efectiva de `100 VU` durante `10 minutos` (`649,655 s`), `12.341/12.341` respuestas HTTP 200 con DTO público válido, `p95 = 249,999 ms ≤ 2.000 ms`, `0 %` HTTP 5xx (`< 1 %`), `0` HTTP 429, `100` claves/IP distintas (`127.16.0.1–127.16.0.100`) con `trust proxy = false`, y `216` muestras de recursos muy por debajo de los límites operativos. Este resultado acredita EQ-01 en laboratorio reproducible y **no** sustituye una prueba posterior sobre infraestructura productiva real una vez existan dominio, VPS y TLS.
