# Matriz de trazabilidad extremo a extremo

Cadena: **RF/RNF → historia de usuario → atributo de calidad → escenario EQ → prueba → resultado → evidencia → SHA**. Solo se registran resultados con evidencia comprobable; lo demás queda como pendiente. Las fuentes son el [catálogo RF](../01-analisis-de-sistema/03-requisitos-funcionales.md), las [historias](../01-analisis-de-sistema/02-historias-del-usuario.md), los [atributos](../01-analisis-de-sistema/04-atributos-de-calidad.md), los [escenarios EQ](../01-analisis-de-sistema/08-escenarios-atributos-calidad.md) y la [trazabilidad SDD](trazabilidad-sdd.md).

## Cómo leer los resultados

- **S = `5fd294c76f360d09ab1ade5c2d870b30d3754234`**: CI con 100 Jest en 9 suites y 52 node:test, sin fallos. [Manifiesto](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/verification-ci.json) y [checks](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/ci-remoto.json).
- **F = `d0a2fc916494b5ef75f4b40ff816e03703c635f9`**: los seis checks (verify, compose, jest, laboratory, sonar y SonarCloud) terminaron en `success`. [Registro](evidence/d0a2fc916494b5ef75f4b40ff816e03703c635f9/ci-remoto.json). F solo agrega documentación, evidencia y dos archivos de prueba respecto de S; no cambia código productivo.
- El manifiesto registra los resultados como **agregados por suite**. No existe desglose de resultado por prueba individual; la columna «Prueba» indica qué archivos cubren cada RF, según la trazabilidad SDD, y «Resultado» el de la suite completa.
- «Verify remoto» agrupa las pruebas de integración y E2E ejecutadas por el job `verify`. Su resultado de F es `success`; el detalle por RF no está en el manifiesto.

## Cobertura: dos métricas distintas

| Métrica | Valor | SHA | Alcance |
| --- | --- | --- | --- |
| Cobertura de líneas Jest | **82,66 %** (3.304/3.997) | S | 45 archivos de `server/**`, sin exclusiones |
| Cobertura de código nuevo en Sonar | **86,7 %** | S | Código nuevo del PR; incluye herramientas y laboratorio; umbral del gate 80 |
| Cobertura de código nuevo en Sonar | **86,6 %** (86,64) | F | Métrica combinada de Sonar para código nuevo (líneas y condiciones) del PR 15, análisis del commit F (2026-11-20T21:50:26Z); gate OK. Por líneas solas son 201 de 1.631 sin cubrir (87,7 %), una cifra distinta que no debe confundirse con el 86,6 % |

Las cifras Jest y Sonar no son intercambiables. Para F solo se registra que el job `jest` terminó en `success`. Los conteos de Jest se conservan en S porque F no tiene manifiesto propio.

## Requisitos funcionales

| RF | HU | Atributo / EQ | Prueba (Jest / node:test / k6) | Resultado | Evidencia | SHA | Estado |
| --- | --- | --- | --- | --- | --- | --- | --- |
| RF-01 Productores y parcelas | HU01 | Seguridad (EQ-04) | node:test `domain`, `password`; verify remoto `integration/api` | Suite sin fallos | [verification-ci](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/verification-ci.json), [CI F](evidence/d0a2fc916494b5ef75f4b40ff816e03703c635f9/ci-remoto.json) | S, F | **Parcial**: sin asociaciones ni georreferenciación completa |
| RF-02 Certificaciones | HU01 | — | Sin prueba | Sin resultado | [trazabilidad SDD](trazabilidad-sdd.md) | — | **Pendiente** |
| RF-03 Cosecha móvil y offline | HU02 | Usabilidad / operación offline (EQ-02) | node:test `harvest-sync`, `offline-catalog`; Jest `harvest-*`; carga servidor sync50; Android físico D01–D11 (`d_physical_probe.dart`) | Servidor: 50/50 ACK y 5 replays sin duplicar (cola RAM). Android físico D11: 33,01 h reales (`boot=16`), bloqueo `needsLogin` con SQLite intacto (31 confirmadas + 1 borrador) y sincronización única post-login (`31→32`) | [sync50](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/lab/sync50.json), [d11-android-24h](evidence/d11-android-24h.json) | S (sync50), pendiente (D11) | **Parcial**: D11 (24 h reales) aprobado; faltan lote de 50 capturas en Android/SQLite real y D12 (corte físico de energía) |
| RF-04 Identificador de lote | HU02, HU03, HU05 | Integridad (EQ-05) | Jest `harvest-domain`, `harvest-application`, `persisted-business` (rollback real); verify remoto | Suite sin fallos | [verification-ci](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/verification-ci.json) | S, F | **Parcial**: demostración manual pendiente; no acredita toda la contención (según el SDD) |
| RF-05 Recepción y pesaje | HU03 | Integridad (EQ-05) | node:test `intake`, `lot-order`; verify remoto `integration/intake` | Suite sin fallos | [CI F](evidence/d0a2fc916494b5ef75f4b40ff816e03703c635f9/ci-remoto.json) | S, F | **Parcial**: decisiones D1–D7 académicas, sin validación agrícola |
| RF-06 Calidad | HU04 | Integridad (EQ-05) | node:test `quality`, `quality-locks`; verify remoto `integration/quality` | Suite sin fallos | [CI F](evidence/d0a2fc916494b5ef75f4b40ff816e03703c635f9/ci-remoto.json) | S, F | **Parcial**: sin reglas agrícolas |
| RF-07 Clasificación | HU04 | Integridad (EQ-05) | Mismas pruebas que RF-06 | Suite sin fallos | Ídem | S, F | **Parcial**: decisión manual, sin reglas definidas por el negocio |
| RF-08 QR y vista pública | HU05, HU07 | Rendimiento (EQ-01), Seguridad (EQ-04) | Jest `publication-query`; node:test `publication`, `public-query`; laboratorio `scripts/sprint02/redis-cycle.js` (SEC-08, contaminación Redis real: 3/3); k6 abuso y capacidad | Capacidad: 33.987 respuestas 200, 0 × 429, 0 × 5xx, p95 2,266 ms, p99 5,253 ms. Abuso: 1.320 de 1.500 × 429 | [k6-capacity-2000](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/lab/k6-capacity-2000.json), [abuso](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/lab/traffic-abuse-10.json), [resultados](resultados-capacidad.md) | S | **Parcial**: screening de meseta de 60 s; EQ-01 no cerrado (falta 100 VU durante 10 min) |
| RF-09 Historial y auditoría | HU03, HU04, HU07 | Integridad y auditoría (EQ-05) | Jest `persisted-business` (rollback al fallar la auditoría); verify remoto `integration/logistics-rollback` | Suite sin fallos | [reporte](reporte-verificacion.md) | S, F | **Parcial**: contención y reejecución real pendientes |
| RF-10 Inventario | HU06 | Integridad (EQ-05) | Jest `inventory`; node:test `logistics`; verify remoto `integration/logistics*` | Suite sin fallos | [CI F](evidence/d0a2fc916494b5ef75f4b40ff816e03703c635f9/ci-remoto.json) | S, F | **Parcial**: empaque, devoluciones y conciliación diferidos |
| RF-11 Transporte | HU06 | Integridad (EQ-05) | Jest `logistics-policies`; Playwright `logistics` | Suite sin fallos | [CI F](evidence/d0a2fc916494b5ef75f4b40ff816e03703c635f9/ci-remoto.json) | S, F | **Parcial**: guía ficticia, sin validez fiscal |
| RF-12 Reportes | HU08 | Rendimiento y analítica (EQ-07) | node:test `reports`; Jest `reports-application`; verify remoto `integration/reports` | Suite sin fallos | [CI F](evidence/d0a2fc916494b5ef75f4b40ff816e03703c635f9/ci-remoto.json) | S, F | **Parcial**: consulta operativa ROP-01; ETL y Datamart no demostrados |
| RF-13 Accesos y RBAC | HU09 | Seguridad (EQ-04) | Jest `http-security`: SEC-01–07 con 15/15 denegaciones HTTP | 15/15 denegaciones; no es una auditoría exhaustiva de permisos | [verification-ci](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/verification-ci.json) | S | **Parcial**: sin administración de usuarios ni MFA |

## Requisitos no funcionales y atributos

El catálogo no define RNF numerados; se trazan los ocho atributos de calidad del [documento de atributos](../01-analisis-de-sistema/04-atributos-de-calidad.md).

| Atributo (RNF) | Escenario | Prueba | Resultado | Evidencia | SHA | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| Seguridad | EQ-04 | Jest `http-security` (SEC-01–07); laboratorio `scripts/sprint02/redis-cycle.js` (SEC-08) | 15/15 denegaciones y 3/3 contaminaciones Redis saneadas. Límite de 60 por minuto por IP en la ruta pública | [validacion-atributos](validacion-atributos.md) | S | **Parcial** |
| Integridad y auditoría | EQ-05 | Jest `persisted-business`; verify remoto | Rollback real comprobado; suites sin fallos | [reporte](reporte-verificacion.md) | S, F | **Parcial** |
| Rendimiento | EQ-01 | k6 progresivo hasta 2.000 VU | Screening correcto con 2.000 VU. Sin cerrar 100 VU durante 10 min | [resultados](resultados-capacidad.md) | S | **Parcial** |
| Control de abuso | EQ-04 y política de límite | k6 abuso desde una sola IP | 1.320 de 1.500 × 429, 0 × 5xx, salida 99. Es un control de abuso, no saturación de hardware | [traffic-abuse-10](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/lab/traffic-abuse-10.json) | S | **Aprobado** como control |
| Disponibilidad | EQ-03 | Redis caído y recuperado; errores SQL 500/503 inyectados | Mismo proceso y adaptador, con retorno a lectura caliente. No es RTO ni disponibilidad mensual | [resultados](resultados-capacidad.md) | S | **Pendiente** (disponibilidad mensual sin medir) |
| Mantenibilidad | EQ-06 | `scripts/check.js` (límites de imports y OpenAPI) | `check` sin fallos en verify. Verifica dirección de dependencias; no simula un cambio localizado | [reporte](reporte-verificacion.md) | S, F (check) | **Parcial** |
| Contrato API (OpenAPI) | Apoya EQ-06; no lo cubre | node:test `openapi-contract` (`tests/support/openapi-contract.js`) | 8/8 en local: 48 operaciones documentadas frente a 48 implementadas, métodos y parámetros de ruta. No compara cuerpos reales, parámetros de consulta ni cabeceras | Código y evidencia local, sin SHA | pendiente | **Pendiente** de commit y CI |
| Usabilidad y offline | EQ-02 | Servidor sync50; Android físico D01–D11 | Servidor: 50/50 ACK en 0,255 s (cola RAM). Android D11: vencimiento real 24 h (33,01 h en `boot=16`), bloqueo `needsLogin` y sincronización única (`31→32`) tras reautenticar | [sync50](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/lab/sync50.json), [d11-android-24h](evidence/d11-android-24h.json) | S, pendiente (D11) | **Parcial**: faltan 50 capturas en Android real y D12 energía |
| Escalabilidad | — | Sin escenario definido | Sin resultado | — | — | **Pendiente** |

## Restricciones de esta matriz

- La prueba Android de 24 horas (D11) se verificó en el dispositivo físico HONOR tras 33,01 horas reales (`boot=16`) y consta en [d11-android-24h.json](evidence/d11-android-24h.json). El corte físico de energía (D12) y el lote de 50 capturas en Android/SQLite real siguen pendientes; Sync50 del servidor no sustituye el lote móvil de 50 capturas.
- Los umbrales de los escenarios EQ son propuestas por validar, no requisitos de nota ni compromisos de producción.
- Un resultado solo pertenece al SHA que lo produjo. Los cambios posteriores necesitan checks de su propia cabeza.
