# FASE 32 — Endurecimiento HTTP y Preparación de Despliegue con Nginx

- **Proyecto:** TRAZA — Trazabilidad Agrícola (`carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`)
- **Fecha:** 2026-12-08
- **Worktree aislado:** `wt-sprint03-fase32-hardening` (`detached HEAD`, sin commits, sin push, sin PR, sin tags)
- **Referencia previa auditada:** `wt-sprint03-fase31-decisiones/docs/07-sprint03/FASE_31_DECISIONES_INFRAESTRUCTURA_Y_RECONCILIACION.md`

> **Convención de estados utilizada en este informe:**
> - **`Implementado`**: cambio escrito en el worktree aislado `wt-sprint03-fase32-hardening`.
> - **`Validado localmente`**: verificado mediante pruebas automatizadas, `docker compose config`, `nginx -t` o ejecución aislada en el host actual sin alterar el entorno permanente.
> - **`Pendiente de integración`**: pendiente de revisión técnica, commit, PR, CI/CD de GitHub Actions y Quality Gate de SonarCloud (y ejecución de la suite CI-gated `tests/jest/http-security.test.js`).
> - **`Pendiente de infraestructura externa`**: depende de servidor Linux definitivo, dominio real, registros DNS/CAA, certificados TLS y secretos productivos (Fase 35).

---

## 1. Baseline y commit de partida

| Elemento | Valor verificado | Estado |
|---|---|---|
| Repositorio oficial (`github`) | `carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura` | Verificado |
| Rama de referencia | `main` | Intacta |
| Commit obligatorio de partida | `93016b50a112d397c2c1e47cef6a31c181cc18b7` | Verificado (`HEAD` del worktree) |
| Versión / Tag oficial | `v0.2.0` (tag anotado `461f06e259ae90d48086a01fe5b24e2959677484`) | Intacto |
| Worktree creado | `wt-sprint03-fase32-hardening` (`detached HEAD 93016b5`) | Aislado |
| Remoto respaldo local (`origin`) | `all-refs.bundle` | Intacto |

---

## 2. Archivos modificados y creados

Todos los cambios residen exclusivamente en `wt-sprint03-fase32-hardening` (sin `git add` ni commits):

### Archivos modificados (sobre `main` @ `93016b50`)
1. `server/http.js` — `parseTrustProxyHops`, `isVersionedAssetPath`, `Cache-Control` diferenciado (`immutable` en `/assets/*` versionados vs `no-store`), configuración explícita de `helmet()` con HSTS de defensa en profundidad deduplicado por Nginx. (**Implementado · Validado localmente · Pendiente de integración**)
2. `server/main.js` — validación temprana de `TRUST_PROXY_HOPS` al arranque y soporte de Redis por archivo de secreto/parámetros discretos vía `resolveRedisConfigFromEnv`. (**Implementado · Validado localmente · Pendiente de integración**)
3. `server/db.js` — `resolvePostgresConfig(env)` con soporte `DATABASE_URL`, parámetros discretos `PG*` y `PGPASSWORD_FILE` con fallo cerrado ante archivos ausentes/vacíos o puerto inválido. (**Implementado · Validado localmente · Pendiente de integración**)
4. `server/adapters/public-cache.js` — `resolveRedisClientOptions` y `resolveRedisConfigFromEnv` con soporte `REDIS_URL`, parámetros discretos, `REDIS_PASSWORD_FILE` y fallo cerrado en producción si falta contraseña. (**Implementado · Validado localmente · Pendiente de integración**)
5. `Dockerfile` — instrucción `HEALTHCHECK` nativa con `node` + `fetch` sobre `/health` sin instalar paquetes adicionales. (**Implementado · Validado localmente · Pendiente de integración**)
6. `.gitignore` — permite rastrear `.env.prod.example` (`!.env.prod.example`) y bloquea la carpeta local `secrets/`. (**Implementado · Pendiente de integración**)

### Archivos creados
1. `compose.prod.yaml` — topología endurecida Nginx -> App -> PostgreSQL 18 / Redis 8 + perfil `ops` (`migrate`), redes segregadas (`edge_net`, `data_net internal: true`), secretos montados `:ro` en `/run/secrets/*`. (**Implementado · Validado localmente (`docker compose config`) · Pendiente de integración / infraestructura externa**)
2. `.env.prod.example` — plantilla exclusivamente de ejemplo (dominio sintético RFC 2606 `traza.example.test`, rutas ficticias de archivos de secreto, **no lista para producción**). (**Implementado · Validado localmente · Pendiente de integración**)
3. `deploy/nginx.conf` — configuración Nginx para **validación local / pre-TLS** (ejecutable como usuario no-root `101:101` con `read_only` y `cap_drop: ALL`, advertencia explícita de que no es apta para producción sin TLS). (**Implementado · Validado localmente (`nginx -t`) · Pendiente de integración**)
4. `deploy/nginx-tls.conf.template` — plantilla HTTPS TLS 1.2/1.3 + redirección `80 -> 443` + HSTS para activar exclusivamente en Fase 35 cuando existan dominio y certificados reales. (**Implementado · Pendiente de infraestructura externa**)
5. `tests/unit/trust-proxy.test.js` — pruebas `node:test` de `TRUST_PROXY_HOPS`, IP del cliente, `X-Forwarded-Proto` HTTPS y anti-spoofing en rate-limiter. (**Implementado · Validado localmente · Pendiente de integración**)
6. `tests/unit/http-hardening.test.js` — pruebas `node:test` de `Cache-Control`, headers de seguridad, `resolvePostgresConfig` y `resolveRedisClientOptions`. (**Implementado · Validado localmente · Pendiente de integración**)
7. `tests/jest/http-hardening.test.js` — cobertura Jest de las nuevas rutas y utilidades de endurecimiento HTTP/secretos para sostener `>= 80 %` en New Code de SonarCloud. (**Implementado · Validado localmente · Pendiente de integración**)
8. `docs/07-sprint03/FASE_32_HARDENING_HTTP_Y_COMPOSE_PRODUCCION.md` — este informe técnico. (**Implementado**)

---

## 3. Cambios HTTP

- **`server/http.js`:**
  - Validación estricta de `trustProxyHops` (`0..2`) antes de registrar middlewares.
  - Configuración explícita de `helmet(...)` con CSP endurecida (sin relajar la política vigente), `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` y `hsts: { maxAge: 31536000, includeSubDomains: true }` (defensa en profundidad; Nginx aplica `proxy_hide_header Strict-Transport-Security` para evitar duplicación en TLS y evitar emisión sobre HTTP plano).
  - Servicio estático separado: `/assets` aplica `Cache-Control: public, max-age=31536000, immutable` solo a archivos con hash de Vite (`isVersionedAssetPath`), mientras `index.html`, `/`, `/q/:id`, `/api/v1/*`, `/api/public/v1/*`, `/health` y respuestas de error reciben `Cache-Control: no-store`.
  - Se conserva `express.json({ limit: "16kb" })`, `cookieParser()`, `app.disable("x-powered-by")`, CSRF/Origin checks, `X-Request-Id` y contratos de error existentes.
- **`server/main.js`:**
  - Valida `APP_ORIGIN` HTTPS (en producción) y `parseTrustProxyHops(process.env.TRUST_PROXY_HOPS)` **antes** de abrir el pool de base de datos o escuchar tráfico.
  - Conecta PostgreSQL mediante `connectDatabase()` (compatible con `DATABASE_URL` o `PG*` + `PGPASSWORD_FILE`) y Redis mediante `resolveRedisConfigFromEnv(process.env)`.

---

## 4. Política `trust proxy`

- **Variable de entorno:** `TRUST_PROXY_HOPS` (validada por `parseTrustProxyHops` al arranque).
- **Valores admitidos:** exclusivamente enteros `0`, `1` o `2` (por defecto `0` si no está definida o vacía).
- **Valores rechazados al inicio (fallo cerrado):** `true`, `false`, `"true"`, `"false"`, `"all"`, `"loopback"`, negativos (`-1`), `>= 3`, decimales (`1.5`), espacios o cadenas no numéricas. Nunca se usa `app.set("trust proxy", true)`.
- **Mapeo en Express:** `app.set("trust proxy", hops > 0 ? hops : false)`.
- **Justificación de topología:**
  - **Desarrollo / pruebas directas (`TRUST_PROXY_HOPS=0`):** Express recibe conexiones directas sin proxy confiable; ignora cualquier `X-Forwarded-For` o `X-Forwarded-Proto` enviado por el cliente y aplica `express-rate-limit` sobre la IP real del socket.
  - **Despliegue Compose con Nginx directo a Internet (`TRUST_PROXY_HOPS=1`):** existe exactamente 1 proxy confiable (`proxy` -> `app` vía `edge_net`). Nginx **sobrescribe** `X-Forwarded-For` y `X-Real-IP` con `$remote_addr` y fija `X-Forwarded-Proto`, impidiendo que un cliente externo inyecte IPs falsas para evadir el límite de tasa.
  - **Topología futura con CDN + Nginx (`TRUST_PROXY_HOPS=2`):** reservado exclusivamente si en Fase 35 se añade un CDN/WAF delante de Nginx con firewall restringido a los CIDRs oficiales del CDN y `set_real_ip_from` configurado.

---

## 5. Política `Cache-Control`

### Verificación de build de Vite (`npm run build`)
El build de Vite (`vite v8.3.8`, `vite.config.js`) produce nombres con hash de contenido en `dist/assets/` y deja `dist/index.html` sin hash:
- `dist/index.html` (`0.49 kB` — **sin hash**, nunca inmutable)
- `dist/assets/hero-campo-BM-bamLu.jpg` (`210.03 kB` — **con hash**)
- `dist/assets/index-C0etjIsu.css` (`25.97 kB` — **con hash**)
- `dist/assets/index-D1ZDkXXJ.js` (`342.96 kB` — **con hash**)

### Matriz de caché aplicada

| Ruta / Recurso | `Cache-Control` emitido por Express | Comportamiento Nginx | Justificación |
|---|---|---|---|
| `/assets/<nombre>-<hash>.<ext>` (no `.html`) | `public, max-age=31536000, immutable` | `proxy_buffering on`, no duplica encabezado | Assets inmutables versionados por Vite |
| `/assets/<archivo-sin-hash>` o `*.html` | `no-store` | No duplica encabezado | Defensa en profundidad contra cacheo accidental |
| `/` y `/index.html` | `no-store` (`cacheControl: false` en `sendFile`) | `proxy_buffering off; proxy_cache off;` | Evita referencias obsoletas a bundles tras despliegue |
| `/q/:id` | `no-store` | `proxy_buffering off; proxy_cache off;` | Consistencia inmediata ante retiro de publicación QR |
| `/api/v1/*` y `/api/public/v1/*` | `no-store` | `proxy_buffering off; proxy_cache off;` | Datos privados/sesiones y proyección pública consistente |
| `/health` y respuestas 4xx/5xx | `no-store` | `proxy_buffering off; proxy_cache off;` | Evita cachear estados de salud o errores |

---

## 6. Headers de seguridad (responsabilidad Express vs Nginx)

No se ha relajado ninguna directiva CSP respecto a `helmet()` por defecto en `main`; al contrario, se endureció `frame-ancestors` (`'self'` -> `'none'`), `X-Frame-Options` (`SAMEORIGIN` -> `DENY`) y `font-src` (`'self' https: data:` -> `'self' data:`). Se mantiene `style-src 'self' 'unsafe-inline'` (más estricto que el valor por defecto de Helmet `'self' https: 'unsafe-inline'`) debido a los estilos en línea de React existentes en `web/main.jsx` (líneas 69, 187, 487, 724 y 735).

| Header / Directriz | Responsable único | Valor | Nota anti-duplicación |
|---|---|---|---|
| `Content-Security-Policy` | **Express (`helmet`)** | `default-src 'self'; base-uri 'self'; font-src 'self' data:; form-action 'self'; frame-ancestors 'none'; img-src 'self' data:; object-src 'none'; script-src 'self'; script-src-attr 'none'; style-src 'self' 'unsafe-inline'` (+ `upgrade-insecure-requests` solo en `production: true`) | Nginx no lo re-emite |
| `X-Frame-Options` | **Express (`helmet`)** | `DENY` | Nginx no lo re-emite |
| `X-Content-Type-Options` | **Express (`helmet`)** | `nosniff` | Nginx no lo re-emite |
| `Referrer-Policy` | **Express (`helmet`)** | `strict-origin-when-cross-origin` | Nginx no lo re-emite |
| `X-Request-Id` | **Express** | UUID por petición | Correlación de logs |
| `X-Powered-By` | **Express** | Deshabilitado (`app.disable`) | Oculta stack Node/Express |
| `Cache-Control` | **Express** | `immutable` en `/assets/*` con hash; `no-store` en el resto | Nginx no añade segundo `Cache-Control` |
| `Permissions-Policy` | **Nginx** | `geolocation=(), microphone=(), camera=()` | Express no la emite |
| `Server` (versión) | **Nginx** | `server_tokens off;` | Oculta versión exacta de Nginx |
| `Strict-Transport-Security` | **Nginx TLS (`nginx-tls.conf.template`) + defensa en profundidad Express** | `max-age=31536000; includeSubDomains` | Express mantiene HSTS habilitado en `helmet()`; Nginx aplica `proxy_hide_header Strict-Transport-Security` para emitirlo una sola vez en HTTPS y suprimirlo en HTTP pre-TLS (RFC 6797) |

---

## 7. `HEALTHCHECK` en `Dockerfile`

Se conservó la imagen base `node:24-alpine` en ambas etapas (sin cambios injustificados de versiones o dependencias) y se añadió:

```dockerfile
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
```

- **Herramientas:** usa `node` + `fetch` nativo de Node 24 ya presentes en la imagen (cero paquetes añadidos).
- **Endpoint real:** `GET /health` (comprueba `SELECT 1` contra PostgreSQL).
- **Sin secretos:** no incrusta credenciales ni tokens; respeta `PORT` (predeterminado `3000`).
- **Validación en imagen final:** verificada con `docker image inspect` y ejecución en contenedor aislado `traza-f32-hc-app` sobre red interna efímera, alcanzando estado `healthy` (`ExitCode: 0`, `FailingStreak: 0`).

---

## 8. Topología Compose (`compose.prod.yaml`)

- **Proyecto aislado:** `name: traza-agricola-prod`, sin ningún `container_name` (cero conflicto con `repo-inventario-{app,db,redis}-1`).
- **Flujo estricto de red:** `Internet -> Nginx (proxy: 80/443 -> 8080/8443) --[edge_net]--> Backend (app:3000) --[data_net internal: true]--> PostgreSQL 18 (db:5432) / Redis 8 (redis:6379)`.
- **Segregación comprobada:** `proxy` solo pertenece a `edge_net` (cero acceso a `db` ni `redis`). Ningún puerto de `app`, `db` o `redis` se publica al host.
- **Migraciones desacopladas:** servicio `migrate` bajo `profiles: ["ops"]`, conectado exclusivamente a `data_net`, con `restart: "no"` y `depends_on: db (service_healthy)`.
- **Persistencia y caché:** PostgreSQL 18 monta el volumen `pgdata_prod:/var/lib/postgresql` (coherente con `compose.yaml`); Redis 8 opera en RAM sin persistencia (`--save "" --appendonly no`).
- **Corrección PG 18 (PR #17):** `db.healthcheck` usa `pg_isready -h 127.0.0.1 -p 5432 -U $${POSTGRES_USER} -d $${POSTGRES_DB}` para evitar la condición de carrera de socket Unix durante `initdb`.
- **Endurecimiento de contenedores:** `cap_drop: [ALL]` en los 5 servicios (con `cap_add` mínimo solo en `db`: `CHOWN`, `DAC_OVERRIDE`, `FOWNER`, `SETGID`, `SETUID`), `security_opt: [no-new-privileges:true]`, `read_only: true` + `tmpfs` en `proxy`, `app`, `migrate` y `redis`, usuario no-root explícito en `proxy` (`101:101`), `app`/`migrate` (`node`), `redis` (`999:1000`), límites de CPU/RAM/PIDs, `restart: unless-stopped` y rotación de logs `json-file`.

---

## 9. Nginx y separación TLS

- **Configuración validable localmente (`deploy/nginx.conf` — `Validado localmente`):**
  - Diseñada específicamente para `nginx:1.30.8-alpine` rootless (`user: 101:101`, `pid /tmp/nginx.pid`, temporales en `/tmp`, `server_tokens off`, `client_max_body_size 32k`, timeouts explícitos y logs JSON).
  - Sonda interna en loopback `127.0.0.1:8081/nginx-health` (inaccesible externamente).
  - Resolución dinámica de `http://app:3000` vía DNS embebido `127.0.0.11`, permitiendo `nginx -t` sin levantar servicios y re-resolución automática si `app` cambia de IP.
  - Reenvío controlado: `Host`, `X-Real-IP $remote_addr`, `X-Forwarded-For $remote_addr` (sobrescribe valores manipulados por el cliente), `X-Forwarded-Proto $scheme`.
  - Rutas diferenciadas: `/assets/`, `/api/`, `/q/`, `/health` y `/`.
  - **Advertencia explícita:** expone HTTP plano en `8080` exclusivamente para validación sintáctica/Compose; **no es apta para producción en Internet**.
- **Plantilla TLS (`deploy/nginx-tls.conf.template` — `Pendiente de infraestructura externa`):**
  - Separada deliberadamente para no romper validaciones locales por certificados inexistentes ni inventar dominios.
  - Define redirección `8080 -> 301 https://$host$request_uri` (con hueco para `/.well-known/acme-challenge/`), listener `8443 ssl` + `http2 on`, `TLSv1.2 TLSv1.3`, montaje `:ro` en `/etc/nginx/certs/{fullchain,privkey}.pem`, `Strict-Transport-Security` único en el borde TLS y `X-Forwarded-Proto https`.
  - **No se ha desplegado ni probado TLS en un servidor real; queda pendiente para Fase 35.**

---

## 10. Manejo de secretos

- **Cero credenciales en YAML ni en Git:** `compose.prod.yaml` no contiene contraseñas ni interpola secretos en URLs.
- **Archivos de secreto montados `:ro` (Docker Compose `secrets:`):**
  - `postgres_password` -> `/run/secrets/postgres_password` consumido por `db` (`POSTGRES_PASSWORD_FILE`), `app` (`PGPASSWORD_FILE`) y `migrate` (`PGPASSWORD_FILE`).
  - `redis_password` -> `/run/secrets/redis_password` consumido por `app` (`REDIS_PASSWORD_FILE`) y leído por `redis` desde archivo hacia stdin `requirepass` (evitando exposición en `env`, `argv` o `ps`).
- **Fallo cerrado en la aplicación:**
  - `resolvePostgresConfig` falla si faltan `DATABASE_URL` y `PGHOST`, si faltan campos `PG*`, si `PGPASSWORD_FILE` no existe o está vacío, o si `PGPORT` es inválido.
  - `resolveRedisClientOptions` / `resolveRedisConfigFromEnv` fallan si `REDIS_PASSWORD_FILE` no existe o está vacío, si `REDIS_PORT` es inválido o si en `NODE_ENV=production` se define `REDIS_HOST` sin contraseña.
  - `redis` en `compose.prod.yaml` aborta arranque si `/run/secrets/redis_password` está vacío.
- **`.env.prod.example`:** contiene únicamente placeholders ficticios (`OWNER_EJEMPLO/REPO_EJEMPLO`, `https://traza.example.test`, `./secrets/*.txt`), no copia nada de `.env` y advierte explícitamente que **no está listo para producción**.

---

## 11. Validaciones ejecutadas

Todas las ejecuciones se realizaron en `wt-sprint03-fase32-hardening` sin detener, recrear ni interferir con los contenedores permanentes de `repo-inventario`:

| # | Validación | Comando / Entorno | Resultado | Clasificación |
|---|---|---|---|---|
| 1 | Build frontend Vite (verificación de hashes en `/assets/*`) | `npm run build` | `OK` (`273 ms`, 3 assets con hash + `index.html` sin hash) | `Validado localmente` |
| 2 | Verificación de módulos, OpenAPI y enlaces Markdown | `npm run check` | `OK` | `Validado localmente` |
| 3 | Formato Prettier (archivos modificados y repositorio) | `prettier --check` + `--end-of-line auto` | `OK` | `Validado localmente` |
| 4 | Suite Node (`node:test`) completa | `npm test` | **84 / 84 PASS** (`0` fallos) | `Validado localmente` |
| 5 | Suite Jest + cobertura | `npm run test:coverage` (PG 18 efímero en `127.0.0.1:55442`, auto-eliminado) | **12 / 13 suites PASS (115 / 115 tests no-CI)**; **1 suite bloqueada por guarda CI** (`http-security.test.js`, 17 tests) | `Validado parcialmente (bloqueo intencional de entorno CI)` |
| 6 | Validación de esquema Compose | `docker compose --project-name traza-f32-validate --env-file .env.prod.example -f compose.prod.yaml config` (+ `--profile ops`) | `OK` (`exit 0`, 5 servicios `db`, `redis`, `app`, `migrate`, `proxy`) | `Validado localmente` |
| 7 | Validación sintáctica Nginx endurecido | `docker run --rm --user 101:101 --cap-drop ALL --security-opt no-new-privileges:true --read-only --tmpfs /tmp... --tmpfs /var/cache/nginx... -v .../deploy/nginx.conf:/etc/nginx/nginx.conf:ro nginx:1.30.8-alpine nginx -t` | `OK` (`syntax is ok`, `test is successful`, `exit 0`) | `Validado localmente` |
| 8 | Build de imagen aislada + prueba runtime de `HEALTHCHECK` | `docker build -t traza-fase32-test:local .` + contenedor `traza-f32-hc-app` en red `--internal` efímera con `PGPASSWORD_FILE` `:ro` + limpieza total en `finally` | `OK` (`0` vulnerabilidades en dependencias de producción; `State.Health.Status = healthy`, `ExitCode = 0`) | `Validado localmente` |

---

## 12. Resultados de pruebas y bloqueos locales

- **Suite Node (`npm test`):** **84/84 aprobadas**, incluyendo:
  - `tests/unit/trust-proxy.test.js` (4 pruebas: default `0`, `1`/`2` saltos + `X-Forwarded-Proto` HTTPS + rechazo de 15 valores inválidos, rate-limit `hops=0`, separación de cuotas y anti-spoofing `hops=1`).
  - `tests/unit/http-hardening.test.js` (4 pruebas: `Cache-Control` en 11 rutas/casos, headers de seguridad `helmet` en `production: true/false`, `resolvePostgresConfig` y `resolveRedisClientOptions`/`resolveRedisConfigFromEnv`).
  - `tests/unit/openapi-contract.test.js` (incluyendo compatibilidad con mock `res` sin `res.set` en el manejador de errores).
- **Suite Jest (`npm run test:coverage`):**
  - **Aprobadas localmente:** `12/13` suites (`115/115` pruebas), incluyendo la nueva `tests/jest/http-hardening.test.js` (`4/4`).
  - **Cobertura Jest local observada en archivos modificados:**
    - `server/adapters/public-cache.js`: `93.61 %` líneas (`91.89 %` ramas; 100 % de las líneas nuevas cubiertas).
    - `server/db.js`: `75.32 %` líneas (`94.11 %` ramas; 100 % de las líneas nuevas `1..57` cubiertas).
    - `server/http.js`: `75.07 %` líneas (`87.5 %` funciones; 100 % de las líneas nuevas cubiertas).
    - Total local sin `http-security.test.js`: `79.93 %` líneas.
  - **Bloqueo local documentado (NO marcado como aprobado):** `tests/jest/http-security.test.js` (`17` pruebas) falló por su guarda intencional de `main` (`process.env.GITHUB_ACTIONS !== "true"` -> *"Suite HTTP exige runner independiente y jest_http:55442 explícito"*). No se falsificó `GITHUB_ACTIONS=true`. Su validación completa queda **Pendiente de integración** al ejecutar el workflow de CI en GitHub Actions.

---

## 13. Riesgos pendientes

1. **Sin TLS activo hasta Fase 35 (`Pendiente de infraestructura externa`):** `deploy/nginx.conf` escucha en HTTP plano solo para validación local; desplegarlo sin sustituirlo por la configuración TLS derivada de `deploy/nginx-tls.conf.template` expondría sesiones y tráfico sin cifrar.
2. **Escalado horizontal limitado a 1 réplica de `app`:** `express-rate-limit` continúa operando en memoria del proceso Node.js.
3. **Deuda técnica CSP (`style-src 'unsafe-inline'`):** sigue siendo necesario mientras `web/main.jsx` mantenga estilos en línea React (`style={{ ... }}` en líneas 69, 187, 487, 724 y 735); no debe retirarse sin migrar esos estilos a clases CSS y validar el frontend real.
4. **Imágenes sin fijar por digest `@sha256` en `compose.prod.yaml` / `Dockerfile`:** se mantuvieron los tags controlados (`node:24-alpine`, `nginx:1.30.8-alpine`, `postgres:18`, `redis:8-alpine`) por regla de Fase 32; el fijado inmutable por digest verificado y escaneo Trivy corresponden a Fase 35 (CD).
5. **Backups, migraciones Expand-and-Contract en CI y prueba sostenida EQ-01:** fuera de alcance de Fase 32 (corresponden a Fases 33 y 36).

---

## 14. Diferencias frente a los borradores originales (`repo-inventario`)

| Artefacto | Borrador original (`repo-inventario`) | Implementación Fase 32 (`wt-sprint03-fase32-hardening`) | Motivo |
|---|---|---|---|
| Reverse proxy | Caddy 2 (`deploy/Caddyfile`) | **Nginx (`deploy/nginx.conf` + `deploy/nginx-tls.conf.template`)** | Coherencia con `docs/02-arquitectura/05-arquitectura-tecnica-despliegue.md` y alcance explícito Fase 32 |
| `compose.prod.yaml` healthcheck PG 18 | `pg_isready -U ... -d ...` (sin TCP) | **`pg_isready -h 127.0.0.1 -p 5432 -U ... -d ...`** | Evita la condición de carrera de `initdb` en PostgreSQL 18 (PR #17) |
| Inyección de secretos | Variables `POSTGRES_PASSWORD` / `REDIS_PASSWORD` en entorno de contenedores | **Docker Compose `secrets:` montados `:ro` en `/run/secrets/*`** (`PGPASSWORD_FILE`, `POSTGRES_PASSWORD_FILE`, `REDIS_PASSWORD_FILE`) | Menor exposición en `docker inspect`/entorno y validación fail-closed |
| Caché `/assets/*` en Express | Ausente en `server/http.js` del borrador | **`Cache-Control: public, max-age=31536000, immutable` solo en `/assets/*` con hash Vite** + `no-store` explícito en `/`, `index.html`, `/q/:id`, `/api/*`, `/health` y errores | Defensa en profundidad independiente del proxy y cumplimiento estricto de Sección 4.2 |
| `Dockerfile` | Fijaba digest del `2026-12-05` sin `HEALTHCHECK` | **Mantiene `node:24-alpine` y añade `HEALTHCHECK` nativo validado en runtime** | Cumple Sección 5 sin cambiar versiones base injustificadamente |
| `.env.prod.example` | Incluía `trazaagricola.com` y variables de backup | **Dominio sintético RFC 2606 (`traza.example.test`) y solo variables de Fase 32** | No inventar dominios reales ni adelantar backups de Fase 33 |
| Pruebas unitarias | `preprod-hardening.test.js` acoplado a `check-migrations-policy.js` y con mojibake UTF-8 | **UTF-8 limpio, sin acoplamiento a Fase 33, más cobertura de `X-Forwarded-Proto`, `Cache-Control` y suite Jest (`tests/jest/http-hardening.test.js`)** | Garantizar compatibilidad CI/SonarCloud `>= 80 %` |

---

## 15. Dependencias externas que bloquean un despliegue real (`Pendiente de infraestructura externa`)

1. Servidor Linux definitivo (staging y/o producción) con Docker Engine y firewall (UFW/Security Groups).
2. Dominio real registrado y definición inmutable de `APP_ORIGIN` y `PUBLIC_BASE_URL` antes de emitir códigos QR físicos.
3. Registros DNS (`A`/`AAAA`/`CNAME`) y `CAA`, más certificados TLS reales (`fullchain.pem`, `privkey.pem`) y mecanismo de renovación automática (ACME/Certbot o TLS Origin + CDN).
4. Generación y custodia fuera de Git de secretos productivos (`postgres_password`, `redis_password`).
5. Flujo de backups cifrados (Fase 33) y pipeline CD con publicación de imagen por digest `@sha256` (Fase 35).

---

## 16. Estado de protecciones

Verificado al cierre de Fase 32:
- `HEAD` de `wt-sprint03-fase32-hardening`: `93016b50a112d397c2c1e47cef6a31c181cc18b7` (`detached HEAD`, `STAGED = 0`).
- Cero commits nuevos, cero `push`, cero PR, cero tags nuevos y cero GitHub Releases.
- `main` local y remoto sin cambios; tag `v0.2.0` sin cambios.
- `repo-inventario` intacto (`chore/preparacion-sprint02`, `402ae50`, remoto `origin` -> `all-refs.bundle` intacto, `.env` original no leído ni copiado).
- Todos los worktrees previos intactos (`wt-fix-sonar-main-coverage`, `wt-fix-jest-postgres-tcp-readiness`, `wt-sprint03-version-0.2.0`, `wt-audit-sprint03-v0.2.0`, `wt-sprint03-fase31-decisiones`).
- Contenedores permanentes Docker `repo-inventario-app-1`, `repo-inventario-db-1` y `repo-inventario-redis-1` activos y saludables (`healthy`), sin operaciones destructivas ni residuos de contenedores/imágenes temporales.
