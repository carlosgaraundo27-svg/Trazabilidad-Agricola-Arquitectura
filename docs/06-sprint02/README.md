# Sprint 2: implementación y validación de la arquitectura

Preparación de entrega de Trazabilidad y Gestión Comercial de Palta Hass. Corte documental: 20/11/2026. **Cumplimiento parcial; no es aprobación docente ni certificación de rendimiento.** Se leyó completo el enunciado oficial de una página antes de implementar esta preparación.

## Lectura y entrega

1. [Fuentes, alcance y SHA](fuentes-y-alcance.md): control del PDF y dossier, rama y protección del ensayo Android.
2. [Matriz de ocho actividades y cinco entregables](matriz-cumplimiento.md): evidencia y faltantes en cada fila.
3. [Reporte de verificación](reporte-verificacion.md): resultados ejecutados, cobertura, fallos y deuda.
4. [Arquitectura, SOLID y patrones](arquitectura-implementada.md): vínculos a código y límites de la interpretación.
5. [Trazabilidad SDD](trazabilidad-sdd.md): RF, aceptación, tareas, archivos y pruebas.
6. [Validación EQ-01 a EQ-07](validacion-atributos.md): medidas, PostgreSQL, Redis, carga y criterios de interrupción.
7. [Guía reproducible y demostración](guia-demostracion.md): comandos seguros, laboratorio externo y API.
8. [Evidencia sanitizada por SHA](evidence/README.md).
9. [Continuidad de esta preparación](continuidad.md).
10. [Mediciones ejecutadas de PostgreSQL, Redis, k6 y sync50](mediciones-ejecutadas.md).
11. [Capacidad separada de abuso, proxy/IP y permisos](capacidad-y-permisos.md).
12. [Resultados nuevos:2.000 VU, permisos y recuperación Redis](resultados-capacidad.md).
13. [Matriz de trazabilidad extremo a extremo](matriz-trazabilidad-extremo-a-extremo.md): RF/RNF, historia, atributo, EQ, prueba, resultado, evidencia y SHA.
14. [Remediación de Quality Gate SonarCloud (Fase 19)](FASE_19_REMEDIACION_SONAR.md): diagnóstico de `3028f842`, corrección de Security/Reliability Rating y ampliación real de pruebas/cobertura `web/` en Jest (pendiente de reanálisis remoto tras push).
15. [Cierre de Sprint 3 y validación sostenida EQ-01 (100 VU / 10 min)](../07-sprint03/README.md): índice de entregables Sprint 3, [validación EQ-01](../07-sprint03/FASE_36_EQ01_VALIDACION_RENDIMIENTO_QR.md), [entrega final](../07-sprint03/ENTREGA_FINAL_SPRINT03.md) y [guía de defensa](../07-sprint03/GUIA_DEFENSA_FINAL_SPRINT03.md) (integrado en `main @ ba081114`; conservando íntegro el screening histórico de 2.000 VU en `resultados-capacidad.md`).

| Entregable oficial | Enlace directo |
| --- | --- |
| Código organizado | [Arquitectura y código concreto](arquitectura-implementada.md) |
| Versión funcional | [Guía de arranque y demostración](guia-demostracion.md) |
| API OpenAPI/Swagger | [Contrato canónico](../03-diseno-de-software/openapi.json) |
| Jest y cobertura | [Reporte](reporte-verificacion.md) y [evidencias por SHA](evidence/README.md) |
| Validación de atributos | [EQ, análisis y pendientes](validacion-atributos.md) |

**Verificación local ejecutada `478a051` (25/11/2026):** Docker Compose saludable (`db`, `redis`, `app` → `GET /health` HTTP 200 `{"status":"ok"}`); Jest local **83/83** (8 suites PGlite en memoria, **2.857/3.997 líneas = 71,47 %**, ramas 88,01 %, funciones 81,08 %, LCOV sanitizado en [jest-coverage-summary.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/jest-coverage-summary.json)); `node:test` **60/60** y `npm run check` **OK**; recorrido funcional E2E de 5 pasos contra `http://localhost:3000` aprobado (27 comprobaciones OpenAPI 3.1 / 40 paths, idempotencia de entrega sin doble descuento y paginación ROP-01 por cursor en [e2e-5steps-localhost.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/e2e-5steps-localhost.json)); `EXPLAIN (ANALYZE, BUFFERS)` en PostgreSQL 18 ([postgres-explain-local.txt](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/postgres-explain-local.txt)); benchmark Redis frío/caliente/`noCache`/degradado ([redis-cache-benchmark.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/redis-cache-benchmark.json); recuperación de caída Redis respaldada en CI `5fd294c` vía `cache-recovery.json`); y pruebas de carga `k6` ([qr-performance.js](../../tests/k6/qr-performance.js)) en `smoke` (1 VU: 30/30 HTTP 200, p95 `24,44 ms`, 0 % 5xx) y progresión `1→10→50→100 VU` (4.802 peticiones, 60 HTTP 200 con p95 `25,02 ms`, 4.742 HTTP 429 por rate-limit `60 req/min/IP`, 0 % 5xx). Evidencia física Android D11 (33,01 h) conservada sin intervención en [d11-android-24h.json](evidence/d11-android-24h.json).

**Nuevo corte ejecutado5fd294c:**100 Jest / 52 node:test aprobados remotamente, cobertura backend **3304/3997=82,66 %**,45 archivos sin exclusiones. [Manifiesto CI](evidence/5fd294c76f360d09ab1ade5c2d870b30d3754234/verification-ci.json). SEC-01–07:15 denegaciones HTTP comprobadas; capacidad2.000 VU con33987 respuestas correctas/0 429/0 5xx y Redis caído/recuperado con3/3 contaminaciones comprobados en [resultados5fd](resultados-capacidad.md). Sonar86,7 % nuevo/gate80 intacto, métrica separada de Jest. [Protocolo y diferencias](capacidad-y-permisos.md).

Corte anterior medido: **02ca31bd03dc1626bc9f0c610405b8a673c0fe07**. Jest: **83/83**; node:test: **49/49**. Mismos45 archivos/3997 líneas: **71,47 % local (2857) /71,52 % PostgreSQL remoto (2859)**, desde8,48 % (339). HTML/LCOV publicados y su importación Sonar confirmada. El gate02ca falló75,5 % nuevo<80; después [CI20be52d](evidence/20be52d72d7ebbe488a660307230d9857f44d4b5/ci-remoto.json) aprobó todos sus checks y Sonar87,1 % nuevo al ejecutar el registrador real, sin exclusiones. La cabeza documental posterior debe tener checks propios. El PDF no fija mínimo; no se debilita el gate del proyecto. Suites y alcance conservados.

La rama `chore/preparacion-sprint02` parte de PR 14, cabeza `2f7a28772bed67ebcce48fec2fc9c0da54a14d99`. El [PR 15 de preparación](https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/pull/15) está publicado en borrador con base `feat/offline-captura-outbox-sync` para aislar su diff. Ambos quedan abiertos, sin fusión. Esto no convierte el incremento offline en parte de main (`0ed299ffa31cd4666e556db38762df7bd313c4bb`, consultado en GitHub).

**Corte anterior02ca en runner aislado:** SQL/Redis reales,50 capturas servidor en0,255371 s y k6 con parada a 10 VU por 1320/1500 respuestas429 (exit99,0 5xx). No se alcanzó 2000 VU. [Resultados y límites](mediciones-ejecutadas.md). **Nuevo corte5fd:** el screening separado sí alcanzó2.000 VU; el abuso de1 IP conserva1320/1500 HTTP429 como control. **Pendientes:** cobertura HTTP fuera del conjunto definido, escala/repeticiones y estabilidad/recuperación extensa Redis,100 VU / 10 min y pruebas con topologías productivas/NAT/TLS, Android50/SQLite/energía D12 *(D11 24 h físico aprobado posteriormente en [d11-android-24h.json](evidence/d11-android-24h.json): 33,01 h)*, monitoreo mensual y ETL/Datamart. El teléfono y sus servicios no se intervinieron.

Los documentos históricos siguen en [Sprint 1](../05-sprint01/README.md), [diseño](../03-diseno-de-software/01-diseno-interno.md) y [C4](../04-modelo-c4/modelo-c4.md). No se trasladaron ni copiaron.
