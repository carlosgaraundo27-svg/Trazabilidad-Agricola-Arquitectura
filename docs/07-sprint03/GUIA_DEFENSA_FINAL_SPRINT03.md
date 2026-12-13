# Guía práctica de demostración y defensa final — Sprint 3 (TRAZA)

- **Proyecto:** TRAZA — Trazabilidad y Gestión Comercial de Palta Hass
- **Repositorio oficial:** `https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`
- **SHA de referencia en `main`:** `ba08111442a3d473e7cede2aa48cc0a47aa74329` (PR #24, PR #25 y PR #26 integrados)
- **Duración objetivo de defensa:** `10 a 12 minutos`
- **Principio rector:** mostrar únicamente evidencia real verificable, explicar decisiones de arquitectura con claridad y distinguir con rigor entre preparación productiva endurecida y despliegue público aún bloqueado por infraestructura externa.

---

## 1. Checklist previa a la presentación (15 minutos antes)

Comprobar cada punto sin alterar el entorno permanente:

- [ ] **GitHub accesible:** repositorio `carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura` abierto en navegador en la rama `main`.
- [ ] **`main` en el SHA correcto:** confirmar `ba08111442a3d473e7cede2aa48cc0a47aa74329` (PR #24, #25 y #26 integrados).
- [ ] **Docker permanente saludable (solo lectura):**
  ```powershell
  docker ps --filter "name=repo-inventario" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
  ```
  Deben figurar `Up ... (healthy)`: `repo-inventario-app-1`, `repo-inventario-db-1`, `repo-inventario-redis-1`.
- [ ] **Backend responde `/health`:**
  ```powershell
  curl.exe -i http://127.0.0.1:3000/health
  ```
  Debe responder `HTTP/1.1 200 OK` con `{"status":"ok"}`, `Cache-Control: no-store`, `X-Frame-Options: DENY` y `Content-Security-Policy`.
- [ ] **Frontend accesible:** abrir `http://127.0.0.1:3000` en una pestaña lista del navegador.
- [ ] **Usuario de demostración disponible sin exponer credenciales:** tener listas las cuentas demostrativas en gestor local/notas privadas; nunca proyectar `.env` ni escribir contraseñas en consola compartida.
- [ ] **Datos ficticios cargados:** verificar que existen productores, parcelas con coordenadas, pre-lotes, lotes publicados con QR y despachos demostrativos.
- [ ] **Mapa GEO-01 operativo:** comprobar que la vista *Productores y parcelas* carga el selector Leaflet y que *Cosecha* / *Acopio* muestran la vista previa de ubicación (nota: los tiles OpenStreetMap requieren conexión a Internet; si falla la red, el selector sigue funcionando con coordenadas manuales y validación de rango).
- [ ] **QR público accesible:** tener abierto un enlace `http://127.0.0.1:3000/q/<publicId>` válido y verificar en DevTools (Network) que solo devuelve `{"lotCode", "stages"}` sin coordenadas ni datos internos.
- [ ] **Evidencias de CI accesibles:** tener abiertas (o en copia local) las pestañas de GitHub Actions (`49124227429`, `49120173203`, `49127204327`).
- [ ] **SonarCloud accesible:** tener abierto `https://sonarcloud.io/project/overview?id=carlosgaraundo27-svg_Trazabilidad-Agricola-Arquitectura`.
- [ ] **Informe EQ-01 y evidencias locales listos (respaldo offline):** tener abiertos localmente [ENTREGA_FINAL_SPRINT03.md](ENTREGA_FINAL_SPRINT03.md), [FASE_36_EQ01_VALIDACION_RENDIMIENTO_QR.md](FASE_36_EQ01_VALIDACION_RENDIMIENTO_QR.md) y [eq01-summary.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/eq01-summary.json) para no depender exclusivamente de Internet.

### Prohibiciones absolutas antes y durante la presentación
- **NO** ejecutar `docker compose down` sobre `repo-inventario`.
- **NO** ejecutar migraciones ni seeds innecesarios sobre la base demostrativa viva.
- **NO** detener, reiniciar ni recrear `repo-inventario-app-1`, `repo-inventario-db-1` o `repo-inventario-redis-1`.
- **NO** abrir `.env`, imprimir contraseñas, tokens, keystores ni claves privadas.
- **NO** afirmar que existe dominio registrado, VPS, TLS público o backup offsite ya operativo.

---

## 2. Guion de defensa estructurado (10–12 minutos)

### Segmento 1 — 0:00–1:00 · Problema y objetivo
- **Qué mostrar en pantalla:** portada de la aplicación (`http://127.0.0.1:3000`) o [modelo C4](../04-modelo-c4/modelo-c4.md).
- **Qué explicar oralmente:** las cooperativas de palta Hass necesitan trazabilidad verificable desde la parcela hasta el despacho y la consulta QR del consumidor, evitando alteraciones retroactivas, fugas de datos privados y pérdida de registros en campo sin conectividad. TRAZA resuelve el ciclo completo con integridad transaccional, seguridad verificable y soporte offline móvil.
- **Archivo/evidencia de respaldo:** [08-escenarios-atributos-calidad.md](../01-analisis-de-sistema/08-escenarios-atributos-calidad.md).
- **Pregunta probable del docente:** *¿Qué problema arquitectónico concreto priorizaron frente a un CRUD tradicional?*
- **Respuesta técnica breve:** priorizamos cuatro invariantes que un CRUD simple no garantiza: inmutabilidad y conservación de masa (`A = H + T + E`) en transacciones PostgreSQL, retiro inmediato del QR público incluso con caché Redis activa, separación estricta de permisos por rol/organización/centro y captura offline idempotente.

---

### Segmento 2 — 1:00–2:00 · Arquitectura
- **Qué mostrar en pantalla:** diagrama C4 ([modelo-c4.md](../04-modelo-c4/modelo-c4.md)) y estructura de carpetas `server/modules/*`.
- **Qué explicar oralmente:** elegimos un **monolito modular con Clean Architecture**: 8 módulos aislados (`access`, `producers`, `harvest`, `intake`, `traceability`, `quality`, `publication`, `logistics`, `reports`) con límites de importación verificados automáticamente en `scripts/check.js` (el dominio nunca importa Express ni `pg`). Frontend React 19/Vite 8, Backend Node.js 24/Express 5, PostgreSQL 18 como fuente de verdad, Redis 8 como caché degradable de lectura pública, cliente móvil Android Flutter con SQLite/AndroidKeyStore, y despliegue preparado en Docker Compose con Nginx `1.30.8-alpine` como único punto de entrada.
- **Archivo/evidencia de respaldo:** [compose.prod.yaml](../../compose.prod.yaml), [scripts/check.js](../../scripts/check.js).
- **Pregunta probable del docente:** *¿Por qué un monolito modular y no microservicios?*
- **Respuesta técnica breve:** el dominio requiere transacciones ACID entre módulos (por ejemplo, consolidación, conservación de inventario y auditoría) y lo opera un equipo pequeño; el monolito modular evita complejidad distribuida innecesaria mientras preserva fronteras verificadas por CI para una futura extracción si el volumen lo justificara.

---

### Segmento 3 — 2:00–4:30 · Demostración funcional en vivo
- **Qué mostrar en pantalla:** aplicación web en `http://127.0.0.1:3000`.
- **Qué explicar oralmente (recorrido ágil):**
  1. **Inicio de sesión y roles:** mostrar cookie `HttpOnly; SameSite=Strict` + `X-CSRF-Token` y segregación de vistas según rol.
  2. **Productores y parcelas:** listado con ubicación geográfica registrada.
  3. **Cosecha:** pre-lote con `Idempotency-Key` UUID y vínculo a parcela.
  4. **Acopio y consolidación:** recepción con pesaje y consolidación de lote.
  5. **Calidad:** evaluación con estados controlados y cierre atómico.
  6. **Publicación QR:** emisión del enlace público `/q/<publicId>` y apertura en otra pestaña mostrando exclusivamente `lotCode` y etapas públicas (`harvest`, `consolidation`), con `Cache-Control: no-store`.
  7. **Inventario y despacho (si el flujo demo está cargado):** balance `A = H + T + E` y reporte operativo `ROP-01`.
- **Archivo/evidencia de respaldo:** [openapi.json](../03-diseno-de-software/openapi.json).
- **Pregunta probable del docente:** *¿Qué ocurre si un lote publicado se retira mientras su DTO sigue cacheado en Redis?*
- **Respuesta técnica breve:** el servicio siempre ejecuta primero `publicGate FOR SHARE` en PostgreSQL 18 antes de aceptar cualquier lectura de Redis; si el lote fue retirado, el endpoint devuelve `404` de inmediato y no entrega el snapshot cacheado. Además, `/q/*` y `/api/public/v1/*` responden `Cache-Control: no-store`.

---

### Segmento 4 — 4:30–5:30 · GEO-01 (Mapa interactivo y privacidad)
- **Qué mostrar en pantalla:** vista *Productores y parcelas* (clic y arrastre sobre el mapa Leaflet, coordenadas a 6 decimales, botón "Usar mi ubicación") y vista previa en *Cosecha*/*Acopio*; luego pestaña `/q/<publicId>` en DevTools.
- **Qué explicar oralmente:** GEO-01 integra Leaflet cargando el módulo de mapa bajo demanda sobre las columnas `latitude`/`longitude` existentes en `producers.parcels`, sin introducir una infraestructura GIS nueva. En Nginx corregimos `Permissions-Policy` a `geolocation=(self)` (manteniendo `microphone=(), camera=()`) para no bloquear la geolocalización de mismo origen bajo HTTPS, y la CSP autoriza únicamente `https://tile.openstreetmap.org`. Las coordenadas exactas son visibles solo para roles internos autorizados y **nunca** salen en el QR público.
- **Archivo/evidencia de respaldo:** [GEO_01_MAPA_INTERACTIVO_PARCELAS.md](GEO_01_MAPA_INTERACTIVO_PARCELAS.md), [deploy/nginx.conf](../../deploy/nginx.conf), [web/maps/ParcelLocationPicker.jsx](../../web/maps/ParcelLocationPicker.jsx).
- **Pregunta probable del docente:** *¿Por qué no muestran el mapa de la parcela en el QR público del consumidor?*
- **Respuesta técnica breve:** por minimización de datos y seguridad física del productor: exponer coordenadas exactas a 6 decimales públicamente permitiría ubicar predios y cosechas de alto valor; `publicDto` valida y rechaza cualquier propiedad privada (`latitude`, `longitude`, placas o conductores).

---

### Segmento 5 — 5:30–6:30 · Seguridad y Android Release
- **Qué mostrar en pantalla:** [.github/workflows/android-release.yml](../../.github/workflows/android-release.yml), [clients/android_b/android/app/build.gradle.kts](../../clients/android_b/android/app/build.gradle.kts) y [scripts/android/verify_release_artifacts.py](../../scripts/android/verify_release_artifacts.py).
- **Qué explicar oralmente:** el cliente Flutter Android compila en Release con **AOT ofuscado** (`--obfuscate --split-debug-info`), **R8** + `proguard-rules.pro` (`minSdk >= 23` para `SessionVault` con `AndroidKeyStore` AES-256-GCM) y **firma fail-closed** (Gradle falla si falta alguna credencial o el alias no existe en el keystore, nunca cae a firma debug). Como el repositorio es público, corregimos el riesgo de visibilidad de artefactos en Actions: `mapping.txt` y los símbolos Dart se cifran con **`age`** usando únicamente el destinatario público `ANDROID_SYMBOLS_AGE_RECIPIENT` (la identidad privada queda fuera de Git y GitHub), y los APK/AAB firmados tienen la puerta `publish_signed_artifacts = false` por defecto.
- **Archivo/evidencia de respaldo:** [FASE_34_AUDITORIA_ANDROID_RELEASE.md](FASE_34_AUDITORIA_ANDROID_RELEASE.md) y log del job `flutter` en CI (`49124227429`).
- **Pregunta probable del docente:** *¿La base SQLite offline en Android está cifrada con SQLCipher?*
- **Respuesta técnica breve:** no, declaramos con transparencia que SQLite offline no usa SQLCipher; la sesión y credenciales no se guardan en SQLite sino en `SessionVault` cifrado con `AndroidKeyStore` AES-256-GCM, y los datos offline almacenados en SQLite son capturas operativas con permisos privados de la app.

---

### Segmento 6 — 6:30–7:30 · Persistencia, migraciones y recuperación
- **Qué mostrar en pantalla:** [POLITICA_MIGRACIONES_EXPAND_CONTRACT.md](POLITICA_MIGRACIONES_EXPAND_CONTRACT.md), [scripts/backup-prod.sh](../../scripts/backup-prod.sh) y [scripts/restore-verify.sh](../../scripts/restore-verify.sh).
- **Qué explicar oralmente:** PostgreSQL 18 y Redis 8 operan en red interna (`data_net: internal: true`) sin puertos públicos. Las migraciones SQL siguen **Expand-and-Contract** validado automáticamente en CI (`scripts/check-migrations-policy.js`): las migraciones históricas `001–008` son inmutables y las operaciones destructivas se bloquean por defecto salvo aprobación explícita documentada. Los respaldos usan `pg_dump -Fc`, cifrado asimétrico `age`, checksum SHA-256, manifiesto JSON y transferencia `rclone` obligatoria en `--mode prod`; `restore-verify.sh` valida descifrado y restauración sobre un contenedor PostgreSQL 18 efímero con `--network none` y readiness TCP (`pg_isready -h 127.0.0.1`), probado E2E en cada CI.
- **Archivo/evidencia de respaldo:** [FASE_33_MIGRACIONES_BACKUP_RESTORE.md](FASE_33_MIGRACIONES_BACKUP_RESTORE.md).
- **Pregunta probable del docente:** *¿Qué hacen si un despliegue nuevo falla después de aplicar una migración?*
- **Respuesta técnica breve:** hacemos rollback únicamente de la imagen de aplicación (`N → N-1`), nunca revertimos el esquema ni restauramos un backup sobre datos vivos; precisamente la política Expand-and-Contract garantiza que la versión `N-1` siga siendo compatible con el esquema expandido.

---

### Segmento 7 — 7:30–9:00 · DevSecOps (GitHub Actions y SonarCloud)
- **Qué mostrar en pantalla:** pestaña de GitHub Actions (`49124227429` y `49127204327`) y panel de SonarCloud (`main` y PR #26).
- **Qué explicar oralmente:** mantenemos un pipeline CI de **7 jobs independientes** (`verify`, `compose`, `jest`, `flutter`, `python`, `laboratory`, `sonar`). El job `sonar` exige coincidencia exacta de `source-sha.txt` en las coberturas de Jest, Dart y Python antes de analizar. Mostramos el Quality Gate `PASSED` con ratings **A/A/A** (`0` vulnerabilidades, `0` bugs, `0` security hotspots, `0 %` duplicación) y cobertura en código nuevo superior al 87–88 % (diferenciándola honestamente de la cobertura global `~79 %`). También mostramos transparencia operativa: cuando el job `flutter` falló en runners públicos por un `HTTP 429 Too Many Requests` externo de Maven Central, se documentó la causa real sin ocultar el fallo ni alterar código.
- **Archivo/evidencia de respaldo:** [.github/workflows/ci.yml](../../.github/workflows/ci.yml), [ENTREGA_FINAL_SPRINT03.md](ENTREGA_FINAL_SPRINT03.md).
- **Pregunta probable del docente:** *¿Cómo evitan que una redirección `www` en Nginx sea vulnerable a open redirect?*
- **Respuesta técnica breve:** en `deploy/nginx-tls.conf.template` eliminamos cualquier uso de `$host` en `return 301`, fijamos bloques `default_server` en `8080` (`421`) y `8443 ssl` (`ssl_reject_handshake on; return 421;`) que rechazan `Host`/SNI desconocidos, y `scripts/render-nginx-tls.js` valida estrictamente el FQDN y prohíbe placeholders residuales; todo esto se prueba con `nginx:1.30.8-alpine` real y 9 sondas en el job `compose` de CI.

---

### Segmento 8 — 9:00–10:30 · Validación sostenida EQ-01
- **Qué mostrar en pantalla:** [FASE_36_EQ01_VALIDACION_RENDIMIENTO_QR.md](FASE_36_EQ01_VALIDACION_RENDIMIENTO_QR.md) y [eq01-summary.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/eq01-summary.json).
- **Qué explicar oralmente:** para cerrar la brecha pendiente del Sprint 2 (donde el screening de `2.000 VU` solo duró 60 segundos), diseñamos el perfil `eq01` en el laboratorio aislado GitHub-hosted: **100 VU durante 10 minutos exactos** (`649,655 s` totales con rampa y bajada), usando **100 IPs IPv4 reales** (`k6 --local-ips 127.16.0.1-127.16.0.100`) con `trust proxy = false` y pausa de 5 s por VU (sin tocar el rate limit de `60 req/min/IP`). Resultado verificado en `6d6fcd4` (CI `49120173203`): **12.341/12.341 HTTP 200 con DTO válido**, **P50 = 3,97 ms**, **P95 = 249,999 ms** (8 veces por debajo del umbral de `2.000 ms`), **0 HTTP 429**, **0 HTTP 5xx**, y CPU host máxima de **4,98 %** sobre 216 muestras cada 3 s. Veredicto: **EQ-01 APROBADO en laboratorio controlado**.
- **Archivo/evidencia de respaldo:** [traffic-eq01-100.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/traffic-eq01-100.json), [k6-eq01-100.json](evidence/6d6fcd426672d9ea174aa97e51b3359e388086e3/k6-eq01-100.json).
- **Pregunta probable del docente:** *¿Este resultado de 250 ms garantiza el mismo rendimiento en producción real?*
- **Respuesta técnica breve:** no; demuestra que el stack de aplicación, PostgreSQL 18 y Redis 8 responde con gran holgura durante 10 minutos sostenidos sin degradación ni fugas de memoria en laboratorio, pero el laboratorio corre sobre loopback sin latencia WAN, TLS, Nginx ni tráfico mixto de escritura. Al desplegar en un VPS real deberá repetirse una validación de aceptación en ese entorno.

---

### Segmento 9 — 10:30–12:00 · Conclusión y limitaciones honestas
- **Qué mostrar en pantalla:** matriz de cierre de [ENTREGA_FINAL_SPRINT03.md](ENTREGA_FINAL_SPRINT03.md).
- **Qué explicar oralmente:** cerramos Sprint 3 con todo el software, seguridad HTTP/Nginx, migraciones, backup/restore cifrado, Android Release AOT/`age`, GEO-01 y rendimiento sostenido EQ-01 integrados y verificados en `main`. Con el mismo rigor declaramos lo que **no** está completado porque depende de infraestructura externa no contratada: registro de dominio (`trazaagricola.com` figura sin registrar en Verisign WHOIS), contratación de VPS Linux, emisión de certificados TLS públicos, cuenta externa `rclone` para backups offsite, configuración de entornos GitHub `production`/`android-release` y escenarios de largo plazo (EQ-03 disponibilidad mensual, EQ-07 ETL/Datamart y D12 corte eléctrico físico).
- **Archivo/evidencia de respaldo:** [ENTREGA_FINAL_SPRINT03.md](ENTREGA_FINAL_SPRINT03.md).
- **Pregunta probable del docente:** *Si hoy les entregaran un VPS y un dominio, ¿qué pasos seguirían para salir a producción?*
- **Respuesta técnica breve:** seguiríamos exactamente el plan documentado en Fase 35: (1) hardening del VPS, UFW `22/80/443`, Docker, `age` y `rclone` offsite; (2) configuración DNS con `A`/`CAA` y política `www`; (3) renderizado de `nginx-tls.conf.template`, emisión ACME/Let's Encrypt y renovación automática; (4) publicación de `APP_IMAGE@sha256` en GHCR, entorno GitHub `production` con aprobación manual, `migrate`, despliegue y prueba de rollback `N→N-1`; y (5) aceptación HTTPS con verificación de backup/restore real antes de emitir ningún QR físico.
