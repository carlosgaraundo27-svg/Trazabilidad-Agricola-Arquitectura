# Guía reproducible y demostración

## Qué puede ejecutarse en esta preparación

Todo parte de la raíz del repositorio. [Evidencia por SHA](evidence/README.md) y [mediciones ejecutadas](mediciones-ejecutadas.md) fijan código/entorno. Comparar antes de reutilizar resultados en otra cabeza. El manifiesto local02ca registra hashes; CI usa PostgreSQL dedicado validado, nunca servicios heredados.

En Windows usar `npm.cmd` porque la política de PowerShell bloquea `npm.ps1`; no cambiar esa política. Las pruebas locales puras ya ejecutadas se reproducen con:

```powershell
node --version
node --test --test-concurrency=1 tests/unit/*.test.js
npm.cmd run check
npm.cmd run format:check
```

No cargar `.env` para esas pruebas. Desde5fd294c, Jest completo incluye HTTP y exige runner independiente/URL JEST_HTTP_DATABASE_URL validada (nota histórica: durante la preparación inicial D11 compartía host; D11 ya finalizó aprobado con 33,01 h en [d11-android-24h.json](evidence/d11-android-24h.json), pero la guarda fail-closed de `http-security.test.js` sigue exigiendo PostgreSQL efímero dedicado en `127.0.0.1:55442/jest_http`). CI prepara jest_business y jest_http separados y produce HTML/LCOV. `node scripts/sprint02/record-tests.js` las ejecuta secuencialmente, quita variables DB/Redis heredadas y escribe evidencia sanitizada nueva por SHA; los logs quedan en `.local/sprint02/<SHA>`. Si el formato local CRLF falla, conserva exit1 y añade diagnóstico `--end-of-line auto`; **no omite ni sustituye** el gate original. Los JSON de Jest con paths absolutos permanecen privados; el manifiesto publicado usa rutas relativas. El HTML está en `coverage/jest/index.html` y LCOV en `coverage/jest/lcov.info`. No versionar todo coverage. [Protocolo nuevo de capacidad/Redis/permisos](capacidad-y-permisos.md) mantiene los controles; `SPRINT02_TRAFFIC_PROFILE=capacity` es otro modelo de tráfico, no un límite relajado.

No ejecutar en esta máquina `npm ci`, build, integración, E2E, Docker, Redis/k6, seeds/migraciones o herramientas Flutter/ADB mientras el ensayo pueda compartir recursos. CI ejecuta instalación/build/SQL/Redis/Playwright en runners ajenos; Flutter test se conserva y se ejecutará solo en SDK/runner independiente, sin seleccionar el dispositivo del ensayo. No iniciar los backends históricos Android.

## Laboratorio: exclusivamente otra máquina/runner

Ruta automática ya ejecutada: el job laboratory de `.github/workflows/ci.yml` llama al workflow reutilizable `sprint02-measurements.yml` en runner GitHub-hosted. `node scripts/sprint02/run-lab.js` rechaza ejecución fuera de ese entorno; crea credenciales efímeras, aplica guardas de base/puertos, mide y detiene escalada ante límites. Artifacts `sprint02-measurements-<head-SHA>` y `lab-coverage-<head-SHA>`30d; Jest HTML/LCOV14d. Descargar los del mismo SHA y preservar fallos/exit99; no repetir etapas superiores tras429.

La receta manual siguiente requiere un host independiente y credenciales nuevas; no ejecutarla aquí. No falsificar variables GITHUB_ACTIONS/RUNNER_ENVIRONMENT para eludir el guard del orquestador.

Las instrucciones siguientes son para Linux/Bash con Node24, npm, Docker Compose y k6 instalados. No se han ejecutado contra esta máquina. Usar el checkout del candidato en el runner, sin mover documentos históricos. Registrar SO, CPU/RAM/disco, versiones, SHA, digests de imágenes y fecha. Revisar que el runner no use teléfono, volúmenes, servicios ni backend del ensayo. Si no se puede garantizar, **posponer**.

```bash
git rev-parse HEAD
node --version
npm --version
docker compose version
k6 version
npm ci --ignore-scripts
npm run build
export SPRINT02_PG_PASSWORD=$(node --input-type=module -e "import {randomBytes} from 'node:crypto'; process.stdout.write(randomBytes(32).toString('hex'))")
export SPRINT02_DATABASE_URL="postgres://sprint02:${SPRINT02_PG_PASSWORD}@127.0.0.1:55442/sprint02_lab"
export SPRINT02_INDEPENDENT_HOST=true
docker compose -f scripts/sprint02/compose.yaml up -d --wait db redis
export SPRINT02_REDIS_URL='redis://127.0.0.1:56382'
read -rs -p 'Contraseña ficticia nueva para las cuentas de este laboratorio: ' SPRINT02_DEMO_PASSWORD
export SPRINT02_DEMO_PASSWORD
export SPRINT02_LOTS=100
node scripts/sprint02/prepare-lab.js
node scripts/sprint02/analyze-postgres.js
```

La contraseña PostgreSQL es aleatoria/efímera, exigida por Compose y mantenida en entorno privado; no imprimirla ni guardarla con resultados. Elegir contraseña demo ficticia de al menos12 caracteres, conservarla solo en entorno privado y no en archivos entregables. El preparador exige base vacía: aplica migraciones actuales y semillas ficticias mediante servicios, crea100 publicaciones y4 despachos ROP y marcador sintético. No borra ni repara otra base; si falla, preservar log y revisar antes de reintentar. Aumentar escala requiere otra base/volumen de laboratorio autorizado y actualizar configuración/guardas en una revisión separada; no reutilizar datos de la demo o del ensayo. Los scripts actuales limitan el nombre/puerto para prevenir destinos accidentales.

Resultados no secretos en `.local/sprint02`: `lab-fixture.json` con IDs ficticios, `postgres-plans.json`, luego `cache-<modo>.json`, `k6-<etapa>.json`. Conservar logs de cada comando y su exit code, también si falla. Esos archivos no se suben automáticamente: revisar datos y copiar **solo resultados sintéticos sanitizados** a un directorio nuevo de evidencia por SHA/entorno. Nunca adjuntar bases, `.env`, cookie jars, tokens, certificados o archivos del teléfono.

Para planes comparables registrar estadísticas y repetir en mismo dataset/recursos. Se puede actualizar estadísticas **solo en este Compose del runner**:

```bash
docker compose -f scripts/sprint02/compose.yaml exec -T db psql -U sprint02 -d sprint02_lab -c 'ANALYZE;'
node scripts/sprint02/analyze-postgres.js
```

Guardar el primer JSON con nombre de corrida antes de repetir: los nombres simples son salida de trabajo, no historial de resultados. Leer [el protocolo de análisis](validacion-atributos.md) antes de interpretar planes o muestras.

## Redis real: cuatro condiciones

En ese mismo laboratorio externo, sin app/carga concurrente durante esta comparación:

```bash
SPRINT02_CACHE_MODE=none node scripts/sprint02/compare-cache.js
SPRINT02_CACHE_MODE=cold node scripts/sprint02/compare-cache.js
SPRINT02_CACHE_MODE=warm node scripts/sprint02/compare-cache.js
docker compose -f scripts/sprint02/compose.yaml stop redis
SPRINT02_CACHE_MODE=degraded node scripts/sprint02/compare-cache.js
docker compose -f scripts/sprint02/compose.yaml up -d redis
```

Repetir warm tras archivar su primer resultado para comprobar recuperación. El script exige Redis realmente inaccesible para degraded; no baja DB ni cambia controles. Cuenta SELECT del repositorio y observa 50 respuestas del caso de uso, no HTTP. Su guarda de base exige marcador sintético. No usar `FLUSHALL`, `down -v` ni comandos del Compose normal.

## Arranque funcional del candidato en runner

Después de preparar la base y construir web, en una terminal del runner:

```bash
NODE_ENV=development HOST=127.0.0.1 PORT=3302 \
APP_ORIGIN=http://127.0.0.1:3302 PUBLIC_BASE_URL=http://127.0.0.1:3302 \
DATABASE_URL="$SPRINT02_DATABASE_URL" REDIS_URL="$SPRINT02_REDIS_URL" \
node server/main.js
```

No usa `--env-file` ni cambia backend alguno existente. Abrir `http://127.0.0.1:3302` en el runner. El laboratorio usa HTTP loopback; **no es despliegue público, HTTPS móvil ni release**. Detener solo ese proceso al terminar, conservando volúmenes y resultados.

## API y visor del contrato

Contrato canónico: [OpenAPI](../03-diseno-de-software/openapi.json), OpenAPI3.1, validado por `npm run check`. Sus schemas y paths son la fuente de los ejemplos. No hay endpoint Swagger añadido al producto. Para visualizarlo, usar Swagger Editor/UI local compatible en el runner, cargando ese archivo en modo lectura; documentar versión/digest del visor. El servidor del contrato predetermina3000; las pruebas de abajo eligen explícitamente3302. No abrir CORS ni modificar APP_ORIGIN para hacer funcionar un visor en otro puerto; ejecutar solicitudes con cliente del laboratorio.

Demostración Node24, en otra terminal del **runner**, con la contraseña ficticia ya exportada. Solo imprime códigos/ID ficticio, mantiene cookie/CSRF en memoria. Las rutas/cuerpos provienen de `/auth/login`, `/pre-lots` y `/producers` del contrato:

```bash
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { labConfig } from './scripts/sprint02/lab-config.js';
import { ids } from './scripts/seed.js';
labConfig(process.env);
const base = 'http://127.0.0.1:3302';
const login = await fetch(base + '/api/v1/auth/login', {
  method: 'POST', signal: AbortSignal.timeout(5000),
  headers: { 'Content-Type': 'application/json', Origin: base },
  body: JSON.stringify({ email: 'campo@example.test', password: process.env.SPRINT02_DEMO_PASSWORD }),
});
assert.equal(login.status, 200);
const session = await login.json();
const cookie = login.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
const key = crypto.randomUUID();
const input = { parcelId: ids.parcel, harvestedAt: '2026-01-02T12:00:00Z', quantity: '12.125', unit: 'kg' };
async function post(route, body, requestKey = key) {
  return fetch(base + '/api/v1' + route, {
    method: 'POST', signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/json', Origin: base, Cookie: cookie,
      'X-CSRF-Token': session.csrfToken, 'Idempotency-Key': requestKey },
    body: JSON.stringify(body),
  });
}
const first = await post('/pre-lots', input);
assert.equal(first.status, 201);
const item = await first.json();
const replay = await post('/pre-lots', input);
assert.equal(replay.status, 200);
assert.equal((await replay.json()).id, item.id);
assert.equal((await post('/pre-lots', { ...input, quantity: '0' }, crypto.randomUUID())).status, 422);
assert.equal((await post('/pre-lots', { ...input, quantity: '12.126' })).status, 409);
assert.equal((await post('/producers', { name: 'Ficticio' })).status, 403);
console.log({ created: first.status, replay: replay.status, preLotId: item.id, validation: 422, conflict: 409, forbidden: 403 });
JS
```

Este ejemplo manual específico no se ejecutó y no modifica la sesión del teléfono; los resultados HTTP reales de sync50 se enlazan aparte. Si no coincide, preservar status/código público y clasificar fallo; no cambiar regla o expectativa para aprobar. La matriz completa negativa incluye sesión expirada, org/centro y CSRF: [EQ-04](validacion-atributos.md).

## k6 en etapas con revisión

El protocolo automático actual ejecuta primero abuso de1 IP y luego, solo si su límite observado es429, capacidad con orígenes TCP reales distintos. [Procedimiento y diferencias](capacidad-y-permisos.md), [resultados5fd](resultados-capacidad.md). El selector `SPRINT02_TRAFFIC_PROFILE=capacity` mantiene60/min/IP; pausa5s/lectura y meseta de60 s. Las instrucciones siguientes corresponden al perfil de abuso previo; no usarlas para simular clientes independientes por cabeceras.

Con app3302 del runner activa, usar ID público de `lab-fixture.json`:

```bash
export SPRINT02_BASE_URL=http://127.0.0.1:3302
export SPRINT02_PUBLIC_ID=$(node --input-type=module -e "import fs from 'node:fs'; console.log(JSON.parse(fs.readFileSync('.local/sprint02/lab-fixture.json')).publications[0].publicId)")
export SPRINT02_SOURCE_SHA=$(git rev-parse HEAD)
SPRINT02_STAGE=smoke k6 run scripts/sprint02/qr-load.js
```

Inspeccionar resultado y recursos, esperar≥60s y solo después elegir la siguiente etapa: `SPRINT02_STAGE=10 k6 run scripts/sprint02/qr-load.js`. Repetir manualmente con50,100,250,500,1000,2000 según la [tabla de duraciones y paradas](validacion-atributos.md). No usar un bucle que ignore fallos y lance todas las etapas. Preservar resumen, exit code y gráficos/recursos del generador y servidor. El limitador de60/min/IP puede impedir avanzar; reportarlo como límite real, no desactivarlo. Etapa programada no equivale a usuarios concurrentes alcanzados ni a capacidad demostrada.

## Recorrido para exponer

| Paso | Qué mostrar con ficción | Qué observar / límite |
| --- | --- | --- |
| Origen | Productor/parcela y pre-lote | Relaciones, unidad, cantidad e ID; no certificación agrícola. |
| Acopio/Calidad | Recibir, revisar discrepancia, consolidar y cerrar evaluación manual | Origen intacto y bloqueo por originales faltantes; calidad no autoriza despacho por sí sola. |
| Logística | Admitir cantidad real→liberar→preparar→reservar→salir→entregar | A=H+T+E; entrega no descuenta otra vez; transporte interno fuera del QR. |
| QR | Publicado→consulta anónima→retirada | DTO limitado; retirada pese a caché; no mejora temporal sin medición. |
| ROP-01 | Centro/período y tránsito/entrega | UTC/cursor/permisos; consulta operativa, no Datamart. |
| Android | Documentos/resultados previos C/D y evidencia física D11 | Captura durable, ACK único y D11 (33,01 h en [d11-android-24h.json](evidence/d11-android-24h.json)) aprobados; D12 energía y lote Android 50 siguen pendientes. |
| Calidad de software | Matriz, HTML/LCOV y faltantes | Cobertura **82,66 %** PG remoto (`5fd294c`) / **71,47 %** PGlite local (`478a051`; `71,52 %` en el corte histórico previo `02ca31b`), mismo alcance; no presentar todos los EQ como aprobados. |

Guías históricas complementarias: [arranque](../../tecnologia/arranque-windows.md), [Acopio](../../tecnologia/acopio.md), [Calidad](../../tecnologia/calidad.md), [QR](../../tecnologia/publicacion-qr.md), [Inventario](../05-sprint01/inventario-implementacion.md), [Android B/C](../../clients/android_b/README.md). Son referencias de sus cortes; no ejecutar sus comandos contra el ensayo activo. El PDF Sprint2 no fija duración de exposición.

## Demostración local reproducible con Docker Compose y k6 (corte `478a051`, 25/11/2026)

Esta secuencia fue ejecutada íntegramente contra la instancia local Docker (`http://localhost:3000`, `compose.yaml`) sin intervenir el teléfono Android ni modificar los documentos del Sprint 1.

### 1. Verificación de salud y visor OpenAPI / Swagger UI
```powershell
docker compose ps
Invoke-WebRequest -Uri http://localhost:3000/health -UseBasicParsing
npm.cmd run check
```
Para inspeccionar los 40 paths y schemas del contrato canónico [openapi.json](../03-diseno-de-software/openapi.json) en modo solo lectura con Swagger UI local (puerto alterno `8080`, sin modificar `APP_ORIGIN` ni CORS):
```powershell
docker run --rm -p 127.0.0.1:8080:8080 -e SWAGGER_JSON=/spec/openapi.json -v "${PWD}\docs\03-diseno-de-software\openapi.json:/spec/openapi.json:ro" swaggerapi/swagger-ui
```

### 2. Verificación funcional en 5 pasos secuenciales (`curl` / REST)
> Nota: usar cuentas ficticias de `.env` (`DEMO_PASSWORD`); nunca exportar ni imprimir contraseñas ni cookies en los entregables.

1. **Origen (`producers` + `harvest`)**: autenticar con `POST /api/v1/auth/login`, crear productor (`POST /api/v1/producers` → `201`), crear parcela (`POST /api/v1/parcels` → `201`) y registrar pre-lote (`POST /api/v1/pre-lots` con `Idempotency-Key` UUID → `201`; reintento idéntico → `200`; contenido alterado con misma clave → `409`; cantidad `"0"` → `422`; sin clave → `400`; sin cookie → `401`; rol `collector` creando productor → `403`).
2. **Acopio y Calidad (`intake` + `traceability` + `quality`)**: recepcionar pre-lote (`POST /api/v1/intake/receipts` → `201`), confirmar (`POST /api/v1/intake/receipts/{id}/confirmation` → `201`), consolidar lote (`POST /api/v1/lots` → `201`), crear evaluación (`POST /api/v1/quality/evaluations` → `201`), comprobar bloqueo sin originales (`POST /api/v1/quality/evaluations/{id}/closure` → `422 QUALITY_INCOMPLETE`) y actor sin concesión (`404 NOT_FOUND`), registrar mediciones (`PUT /api/v1/quality/evaluations/{id}` → `200`) y cerrar (`POST /api/v1/quality/evaluations/{id}/closure` con `result: "accepted"` → `201`).
3. **Logística e Inventario (`logistics`)**: admitir cantidad verificada exacta (`POST /api/v1/inventory/entries` → `201`), liberar (`POST /api/v1/inventory/entries/{id}/release` → `201`), preparar despacho (`POST /api/v1/shipments` → `201`), reservar (`POST /api/v1/shipments/{id}/reservation` → `201`), despachar (`POST /api/v1/shipments/{id}/departure` → `201`) y entregar (`POST /api/v1/shipments/{id}/delivery` → `201` con `onHandKg="0.000"`, `inTransitKg="0.000"`, `deliveredKg="37.125"`; replay idéntico → `200` sin doble descuento).
4. **Consulta Pública y QR (`publication`)**: publicar lote (`POST /api/v1/publications/lots/{id}` → `201`), obtener imagen QR (`GET /api/v1/publications/lots/{id}/qr` → `200 image/png`), consultar anónimamente sin cookie (`GET /api/public/v1/lots/{publicId}` → `200` con DTO mínimo `["lotCode","stages"]`) y retirar (`POST /api/v1/publications/lots/{id}/withdrawal` con `{"expectedVersion": 1}` → `201`, tras lo cual `GET /api/public/v1/lots/{publicId}` devuelve `404`).
5. **Reporte Operativo ROP-01 (`reports`)**: consultar `GET /api/v1/reports/shipments?centerId=<uuid>&from=<iso>&to=<iso>&limit=1` → `200`, continuar paginación con `afterDepartedAt` y `afterShipmentId` devueltos en `nextCursor`, y verificar rechazo `403 CENTER_FORBIDDEN` para un usuario `viewer` sin concesión de centro.

Resultado real registrado en [e2e-5steps-localhost.json](evidence/478a05106f747d035e1a7dae6496d1fb0c8c0689/e2e-5steps-localhost.json).

### 3. Ejecución local de Jest (cobertura) y k6 (`EQ-01`)
```powershell
# Suites Jest locales (8 suites / 83 pruebas en PGlite en memoria; http-security.test.js corre en CI dedicado)
node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --coverage --testPathIgnorePatterns=http-security.test.js

# Prueba k6 smoke (1 VU) y escalonada (1 -> 10 -> 50 -> 100 VU) sobre un publicId activo
# Opcional: añadir -e SUMMARY_OUT=<ruta.json> para exportar métricas JSON; esperar >=60 s entre corridas por el límite 60 req/min/IP
k6 run -e BASE_URL=http://localhost:3000 -e PUBLIC_ID=<uuid-publicado> -e STAGE=smoke tests/k6/qr-performance.js
k6 run -e BASE_URL=http://localhost:3000 -e PUBLIC_ID=<uuid-publicado> -e STAGE=stepped tests/k6/qr-performance.js
```
