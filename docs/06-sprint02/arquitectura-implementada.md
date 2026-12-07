# Arquitectura implementada, SOLID y patrones

Referencia productiva conservada desde2758271ad96aa8735f35644efe42b2a02a9ff539 hasta02ca31bd03dc1626bc9f0c610405b8a673c0fe07; las nuevas pruebas/mediciones sí cambian y quedan atribuidas en el [reporte](reporte-verificacion.md). Los enlaces locales corresponden a archivos productivos conservados; la [matriz](matriz-cumplimiento.md) fija enlaces GitHub por SHA. No se modificó producción para demostrar un principio.

## Estilo y dependencias reales

Backend monolítico modular Express: acceso, productores, cosecha, Acopio/Calidad, trazabilidad, publicación, logística/inventario y reportes. React y Flutter son clientes; PostgreSQL es autoridad transaccional; Redis es un adaptador opcional de lectura pública. No hay despliegues independientes por módulo ni microservicios acreditados. [C4 implementado](../04-modelo-c4/modelo-c4.md) y [objetivo](../04-modelo-c4/modelo-c4-objetivo.md) conservan su distinción.

| Frontera | Código concreto | Dirección y evidencia |
| --- | --- | --- |
| Regla / validación | [harvest/domain.js](../../server/modules/harvest/domain.js), [logistics/domain.js](../../server/modules/logistics/domain.js) | No importan Express, pg ni repositorios. Zod valida entradas y BigInt conserva milésimos. Jest ejecuta ambos. |
| Caso de uso | [harvest/application.js](../../server/modules/harvest/application.js): `harvestService.create` | Recibe `repository`, `unitOfWork`, `access`, `producers`. Revalida origen antes de replay y orquesta auditoría. Jest verifica resultados con puertos ficticios. |
| Adaptador SQL | [harvest/repository.js](../../server/modules/harvest/repository.js) | SQL/mapeo fuera del caso de uso. [Jest persistido](../../tests/jest/persisted-business.test.js) ejecuta repositorios/composición reales: PGlite local y PostgreSQL18 dedicado CI. La [integración API](../../tests/integration/api.test.js) se conserva. |
| Composición | [composition.js](../../server/composition.js): `compose` | Único ensamblado de factories/repositories; `unitOfWork = fn => db.transaction(fn)` compartido entre operaciones y auditoría. |
| Adaptador HTTP | [http.js](../../server/http.js), [publication-http.js](../../server/publication-http.js) | Autenticación, validación y códigos HTTP; invoca servicios, no integra reglas en React. |
| Cliente durable | [Android B/C](../../clients/android_b/README.md) | Outbox SQLite local, envío manual/foreground. Evidencia previa, no reejecutada aquí; no cola remota ni servicio background garantizado. |

`scripts/check.js` pasó: detecta ciertas importaciones tecnológicas en `*domain.js` e imports cruzados explícitos entre módulos, valida sintaxis y contrato. Su regex no cubre todos los imports dinámicos, alias, responsabilidades semánticas ni inversiones posibles en application/repository. No se presenta como prueba completa de Clean Architecture. Los contratos son objetos JavaScript, sin chequeo estático de interfaces.

## SOLID con alcance demostrable

| Principio | Ejemplo concreto | Evidencia y límite |
| --- | --- | --- |
| SRP | Dominio de cosecha valida; aplicación crea/reconcilia/audita; repositorio persiste. | [Jest dominio](../../tests/jest/harvest-domain.test.js) y [aplicación](../../tests/jest/harvest-application.test.js) ejecutados. SRP es separación de razones de cambio, no una afirmación por cantidad de carpetas. |
| OCP | `publicationService({cache})` permite elegir `noCache` u otro adaptador sin cambiar `query`. | [Jest consulta](../../tests/jest/publication-query.test.js) usa noCache/memoria/fallo con igual DTO. Extensión comprobada de ese puerto; no garantiza extensibilidad de todo el sistema. |
| LSP | Puerto asíncrono get/set/delete/close; miss `null`, fallo capturado por `cached`. `noCache` no debe autorizar publicación retirada. | Se prueba sustitución parcial del camino `query`; el doble mínimo no ejerce delete/close. [Prueba Redis real existente](../../tests/redis/public-cache.test.js) y [comparación real](mediciones-ejecutadas.md) ejecutadas en runner independiente; no en servicios locales. No equivalen a prueba completa de sustitución. |
| ISP | El caso de uso de cosecha consume métodos acotados de origen y autorización; no recibe acceso directo a todas las tablas. | Contratos visibles en los parámetros/métodos. El objeto `access` compartido es más amplio que la necesidad de un consumidor; ISP es parcial, no un cumplimiento global probado. |
| DIP | `harvestService` y `publicationService` reciben puertos; `compose` decide implementaciones. | Ninguna aplicación importa el repositorio de otro módulo; se puede probar sin pg/Express. No confundir inyección de funciones con garantía automática de todas las dependencias. |

## Patrones presentes

| Patrón | Código y responsabilidad | Motivo / verificación |
| --- | --- | --- |
| Repository | `harvestRepository`, `publicationRepository`, `reportsRepository` | Encapsulan SQL parametrizado y proyecciones. Cambiar persistencia no debería reescribir la regla. Pruebas SQL previas/integración preservadas; Jest persistido ejecuta repositorios reales, incluidos publish/withdraw y rollback por fallo audit. |
| Composition Root | `compose` en `server/composition.js` | Centraliza ensamblado y puertos entre módulos; evita que dominio elija infraestructura. Revisión de imports ejecutada con límites indicados. |
| Unit of Work | [db.js](../../server/db.js): BEGIN/COMMIT/ROLLBACK/finally release; `unitOfWork` en `compose` | Escrituras, hechos y audit comparten conexión. [Rollback logístico](../../tests/integration/logistics-rollback.test.js) y [sync](../../tests/integration/harvest-sync.test.js) existentes verifican efecto atómico en DB real; Jest persistido también induce fallo de audit y comprueba rollback real en CI; el fake aislado por sí solo no lo prueba. |
| Adapter / estrategia de caché | [public-cache.js](../../server/adapters/public-cache.js): redisCache/noCache | Separa SDK Redis del caso de uso; timeouts y degradación genérica. Guard obligatorio PostgreSQL conserva retiro aunque falle invalidación. La comparación real reduce snapshots con caché caliente; no prueba mejora estable de latencia ni disponibilidad. |
| Outbox local e identidad idempotente | [especificación C](../03-diseno-de-software/13-incremento-C-captura-offline.md), [sync-application.js](../../server/modules/harvest/sync-application.js) | Confirmación+outbox SQLite atómica; recibo por identidad/cuerpo y autorización actual antes de replay. Evidencia nativa previa atribuida a PR14; ensayo físico D11 (33,01 h ≥ 24 h) aprobado posteriormente en [d11-android-24h.json](evidence/d11-android-24h.json); D12 (corte de energía) y lote Android 50 pendientes. |

No se añadieron factories decorativas, jerarquías ni repositorios nuevos para simular SOLID. El valor es conservar límites verificables mientras se explican sus excepciones.

## Verificación arquitectónica en corte local `478a051` (25/11/2026)

| Principio / Patrón | Ubicación exacta verificada | Comprobación ejecutada en `478a051` |
| --- | --- | --- |
| **SRP** | [harvest/domain.js](../../server/modules/harvest/domain.js) (regla pura Zod), [harvest/application.js](../../server/modules/harvest/application.js) (orquestación/idempotencia/auditoría), [harvest/repository.js](../../server/modules/harvest/repository.js) (SQL) | `npm run check` confirmó 0 imports de infraestructura en `*domain.js` y 0 imports cruzados entre los 8 módulos; Jest validó dominio (100 % líneas) y aplicación por separado. |
| **DIP** | [composition.js](../../server/composition.js) (`compose(db, { cache, baseUrl, production, log })`) | Todos los servicios reciben `repository`, `unitOfWork` y puertos de colaboración por inyección; permite ejecutar 8 suites Jest con PGlite WASM y dobles sin levantar Express ni PostgreSQL externo. |
| **LSP / OCP** | [public-cache.js](../../server/adapters/public-cache.js) (`noCache` vs `redisCache`) | Benchmark local ([redis-cache-benchmark.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/redis-cache-benchmark.json)) verificó idéntico DTO público con `redisCache` (frío/caliente), `noCache` y Redis inaccesible (30/30 errores capturados con fallback PostgreSQL); la recuperación tras caída/reconexión de Redis cuenta con evidencia serializada en CI `5fd294c` (`cache-recovery.json`). |
| **Repository + Composition Root + Unit of Work** | [db.js](../../server/db.js) (`BEGIN`/`COMMIT`/`ROLLBACK`/`finally release`), [composition.js](../../server/composition.js), [publication/repository.js](../../server/modules/publication/repository.js), [reports/repository.js](../../server/modules/reports/repository.js) | Recorrido E2E 5 pasos en Docker (`localhost:3000`) y prueba de rollback en [persisted-business.test.js](../../tests/jest/persisted-business.test.js) confirmaron atomicidad y conservación `A = H + T + E` sin doble descuento al reintentar entrega. |
