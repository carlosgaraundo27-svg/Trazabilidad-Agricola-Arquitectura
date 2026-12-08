# FASE 33 — Política de Migraciones Expand-and-Contract y Backup/Restore PostgreSQL 18

- **Proyecto:** TRAZA — Trazabilidad Agrícola (`carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura`)
- **Fecha:** 2026-12-08
- **Worktree aislado:** `wt-sprint03-fase33-backup-migrations` (`detached HEAD`, sin commits, sin push, sin PR, sin tags ni Releases)
- **Estado de implementación:** **Implementado y validado localmente en entornos sintéticos efímeros** (sin despliegue, sin activación systemd, sin proveedores cloud/offsite ficticios).

---

## 1. Baseline de `main`

| Referencia | Valor verificado |
|---|---|
| Repositorio oficial (`github`) | `carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura` |
| Commit oficial de partida (`github/main`, integración PR #19) | `ffeeb333b2d09e61f20e727ab6850d9642552974` |
| PR previo integrado | PR #19 (`feat(sprint03): harden HTTP and prepare production Compose with Nginx`) |
| Versión del producto | `v0.2.0` |
| Worktree creado | `wt-sprint03-fase33-backup-migrations` (`detached HEAD ffeeb33`) |

---

## 2. Estado del workflow posterior al PR #19

- **Workflow Run:** https://github.com/carlosgaraundo27-svg/Trazabilidad-Agricola-Arquitectura/actions/runs/48104195343
- **SHA ejecutado:** `ffeeb333b2d09e61f20e727ab6850d9642552974`
- **Resultado global:** **`completed / success`** (**7 / 7 jobs en `success`**: `verify`, `jest`, `compose`, `flutter`, `python`, `laboratory`, `sonar`).
- **SonarCloud `main` Quality Gate:** **`OK` (`PASSED`)**.

---

## 3. Auditoría de migraciones históricas (`migrations/001`–`008`)

Se inspeccionaron los 16 archivos históricos (`001_initial` a `008_harvest_sync`, pares `.up.sql` y `.down.sql`) y `scripts/migrate.js` sin modificarlos:

1. **Orden de aplicación:** `scripts/migrate.js` filtra `/^\d+_[a-z_]+\.up\.sql$/`, ordena lexicográficamente (`001`..`008`), extrae el prefijo numérico (`version`) y omite versiones ya presentes en `public.schema_migrations`. Los archivos `.down.sql` son históricos de referencia y nunca son ejecutados por `scripts/migrate.js` (*forward-only*).
2. **Mecanismo de registro:** tabla `public.schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`, creada con `CREATE TABLE IF NOT EXISTS` y protegida al inicio de la transacción con `LOCK TABLE public.schema_migrations IN EXCLUSIVE MODE`.
3. **Ejecución transaccional:** todas las migraciones pendientes se aplican dentro de una única transacción `BEGIN ... COMMIT` (`db.transaction`). `001` divide sentencias por `;`; `002`–`008` inician con `-- statement` para preservar `;` dentro de funciones PL/pgSQL.
4. **Operaciones destructivas históricas vs nuevas reglas:**
   - Ninguna migración `001`–`008` contiene `DROP TABLE`, `DROP COLUMN`, `RENAME`, `ALTER COLUMN TYPE`, `SET NOT NULL` ni `TRUNCATE` de datos (las apariciones de `TRUNCATE` en `002`–`008` son triggers `BEFORE TRUNCATE` de inmutabilidad).
   - Existen **3 `DROP CONSTRAINT` históricos** en `003_quality.up.sql`, `005_publication.up.sql` y `006_inventory.up.sql` para reemplazar el `CHECK` de `access.center_grants(action)` ampliando acciones permitidas. Se tratan como **históricos inmutables** (no se reescriben); la nueva regla estricta aplica únicamente a migraciones nuevas/modificadas respecto de la base.
5. **Gestión de fallo parcial:** cualquier error SQL dispara `ROLLBACK` de toda la transacción pendiente, evitando versiones aplicadas a medias en `schema_migrations`.
6. **Restricciones actuales para actualizaciones sin parada (*zero-downtime*):**
   - Al ejecutarse todo dentro de una transacción, PostgreSQL no permite `CREATE INDEX CONCURRENTLY` dentro de `scripts/migrate.js`; los `CREATE INDEX` actuales adquieren `SHARE` lock.
   - `ADD CONSTRAINT` sin `NOT VALID` + `VALIDATE CONSTRAINT` escanea tablas activas bajo `ACCESS EXCLUSIVE LOCK`.
   - En producción las migraciones corren desacopladas vía el perfil `ops` (`compose.prod.yaml`: `migrate`) antes de levantar `app`, exigiendo compatibilidad con `N-1`.

---

## 4. Política EXPAND

Documentada formalmente en [POLITICA_MIGRACIONES_EXPAND_CONTRACT.md](POLITICA_MIGRACIONES_EXPAND_CONTRACT.md):
- Prioriza cambios aditivos compatibles con `N-1`: nuevas tablas, nuevas columnas `NULL` o con `DEFAULT` seguro, índices con estrategia segura y restricciones compatibles (`NOT VALID` + `VALIDATE CONSTRAINT`).
- Mantiene convivencia de lectura/escritura entre versión anterior y nueva del backend.
- Prohíbe modificar o eliminar migraciones históricas ya integradas.

---

## 5. Política CONTRACT

Prohibidas por defecto en el flujo ordinario de CI: `DROP TABLE`, `DROP COLUMN`, `DROP CONSTRAINT`, `RENAME COLUMN`, `RENAME TABLE`, `ALTER COLUMN ... TYPE`, `SET NOT NULL` y `TRUNCATE` de datos.

Cualquier operación CONTRACT exige:
1. Migración EXPAND previamente integrada.
2. Código nuevo desplegado y verificado.
3. Comprobación de que ningún proceso anterior usa la estructura.
4. Backup cifrado reciente y verificado.
5. Aprobación explícita documentada (ADR o ticket).
6. Ejecución controlada fuera del flujo ordinario automático.

Formato obligatorio del marcador SQL (sin variables de entorno que otorguen aprobación implícita):
```sql
-- contract-approved: ticket=ADR-015 | approver=arquitectura | date=2026-12-08 | backup-verified=sha256:ref-respaldo
```

---

## 6. Validador y reglas (`scripts/check-migrations-policy.js`)

Reimplementación limpia desde cero del concepto de Fase 31, eliminando los defectos SonarCloud detectados previamente:
- **Cero ejecución de Git dentro del validador** (elimina `execFileSync("git", ...)` / `javascript:S4036`).
- **Cero `await` en bucles** (carga concurrente con `Promise.all`, elimina `javascript:S9382`).
- **Escáner lineal $O(n)$ (`stripSqlCommentsAndLiterals`):** retira comentarios `--`, bloques `/* ... */` (incluidos anidados) y literales `'...'`, evitando falsos positivos por palabras clave en comentarios o cadenas, así como en triggers `BEFORE TRUNCATE`.
- **Validaciones aplicadas:** nomenclatura `NNN_nombre.(up|down).sql`, inmutabilidad de archivos históricos (`M`/`D`/`R`/`C` rechazados), rechazo de archivos vacíos/sin SQL ejecutable, detección statement-by-statement sin backtracking ReDoS de operaciones CONTRACT, y validación estricta de los 4 campos de `-- contract-approved:` (incluyendo fecha calendario ISO real y rechazo de placeholders `TBD`/`TODO`/`none`).
- **Limitaciones documentadas del análisis estático:** no garantiza detectar cambios semánticos dentro de funciones PL/pgSQL, triggers, reglas `CHECK` complejas ni permisos `GRANT/REVOKE`; la revisión manual en PR sigue siendo obligatoria.

---

## 7. Integración CI (`.github/workflows/ci.yml`)

- Se mantienen exactamente los **7 jobs** actuales (`verify`, `jest`, `compose`, `flutter`, `python`, `laboratory`, `sonar`).
- En `verify`:
  - Se actualiza `actions/checkout@v4` con `fetch-depth: 0` (justificación: un clone superficial `depth: 1` impide calcular `git diff --name-status <base>...HEAD` en PRs multi-commit o rangos de `push`).
  - Se añade el paso **`Validar política de migraciones Expand-and-Contract`** compatible con `pull_request`, `push` y `workflow_dispatch`: Git genera la lista `--name-status` en un archivo temporal (`trap 'rm -f "$STATUS_FILE"' EXIT`) usando variables `env:` (sin interpolar `${{ ... }}` en shell) y lo entrega a `node scripts/check-migrations-policy.js --status-file "$STATUS_FILE"`.
  - Pasa cuando no hay migraciones modificadas (validando nomenclatura de las 16 históricas) y falla con código `1` ante cambios destructivos no autorizados o modificación de históricos.

---

## 8. Diseño de backup PostgreSQL 18 (`scripts/backup-prod.sh`)

- Compatible con PostgreSQL 18 (`pg_dump --format=custom --compress=6 --no-owner --no-privileges --lock-wait-timeout=30000`) y con los secretos por archivos de Fase 32 (no imprime credenciales ni lee contraseñas en logs o manifiestos).
- `set -euo pipefail`, `umask 077`, directorio temporal restringido (`mktemp -d`, `chmod 700`) limpiado en `trap cleanup EXIT`, borrando el dump sin cifrar inmediatamente tras cifrar.
- Artefactos con sello UTC: `<db>_YYYYMMDDTHHMMSSZ.dump.age`, `.dump.age.sha256` y `.manifest.json` (`chmod 600`).
- **Separación estricta de modos:**
  - `--mode prod` (predeterminado): usa `compose.prod.yaml`, exige `BACKUP_AGE_RECIPIENT`, `OFFSITE_TARGET` y `RCLONE_CONFIG` externo; falla si falta cualquiera de ellos.
  - `--mode test-local`: exclusivo para pruebas sintéticas aisladas contra un contenedor efímero; rechaza `repo-inventario*` y nombres de bases productivas (`*prod*`, `trazabilidad`, `postgres`).

---

## 9. Cifrado `age`

- Cifrado asimétrico con clave pública `age1...` (`age -r "$BACKUP_AGE_RECIPIENT"`), validada estrictamente en formato (fallo cerrado si está ausente o usa placeholders).
- La clave privada **nunca** reside en el servidor de producción ni en Git; únicamente se utiliza fuera del host para pruebas de restauración o recuperación controlada.

---

## 10. SHA-256 y manifiesto

- Se genera `<archivo>.dump.age.sha256` y se verifica inmediatamente con `sha256sum -c` antes de dar por válido el artefacto.
- `<base>.manifest.json` registra únicamente metadatos no sensibles (`schema_version`, `created_at_utc`, `mode`, `database`, `artifact_filename`, `sha256_filename`, `artifact_size_bytes`, `sha256`, `encryption`, `format`, `offsite_required`, `offsite_target_configured`, `offsite_uploaded`).

---

## 11. Destino remoto configurable (`rclone`)

- Interfaz agnóstica de proveedor basada en `rclone` (`OFFSITE_TARGET` + `RCLONE_CONFIG` externo al repositorio, sin proveedor cloud fijado).
- En `--mode prod`, `OFFSITE_TARGET` y `RCLONE_CONFIG` son **obligatorios**: la ausencia de destino remoto produce fallo explícito (`exit 1`), impidiendo interpretar un respaldo solo local como backup productivo exitoso.
- Verifica la transferencia remota (`rclone check` / `rclone lsf`) antes de subir el manifiesto con `"offsite_uploaded": true`.

---

## 12. Retención GFS (`PROPUESTA PROVISIONAL — NO APROBADA`)

Propuesta inicial sujeta a aprobación del propietario y selección de proveedor externo:
- **Diarios:** últimos **7 días** -> `<remoto>/daily/YYYY/MM/<db>_YYYYMMDDTHHMMSSZ.dump.age`
- **Semanales:** últimas **4 semanas** (p. ej. domingo UTC) -> `<remoto>/weekly/YYYY/Www/<db>_YYYYMMDDTHHMMSSZ.dump.age`
- **Mensuales:** últimos **12 meses** (p. ej. día 1 UTC) -> `<remoto>/monthly/YYYY/MM/<db>_YYYYMMDDTHHMMSSZ.dump.age`

**Protección activa:** `scripts/backup-prod.sh` **no ejecuta borrados automáticos remotos** mientras no exista proveedor y política de retención aprobados por el propietario.

---

## 13. Procedimiento de restauración verificada (`scripts/restore-verify.sh`)

Valida secuencialmente:
1. Guardas fail-closed antes de tocar Docker: exige `--confirm-disposable-test`, exige `--verify-db` con patrón obligatorio `^traza_restore_test_[a-z0-9_]+$` (bloquea `prod`, `production`, `trazabilidad`, `postgres`, etc.), rechaza `--host` / `PGHOST` remotos y exige `BACKUP_AGE_IDENTITY` válido.
2. Integridad `sha256sum -c` sobre `.dump.age`.
3. Existencia y coherencia de `.manifest.json` (`encryption=age`, `format=pg_dump-custom`, `sha256` y `artifact_filename`).
4. Descifrado `age -d` en `mktemp -d` (`umask 077`, limpieza en `trap`).
5. Contenedor `postgres:18` efímero con `--network none` y espera determinista TCP (`pg_isready -h 127.0.0.1 -p 5432` + `SELECT 1`, corrección PR #17).
6. Validación de TOC mediante `pg_restore --list`.
7. Restauración real (`pg_restore --no-owner --no-privileges --exit-on-error --single-transaction`) y consultas SQL de verificación (`public.schema_migrations` + `--expect-schemas` / `--verify-sql`), destruyendo el contenedor al salir.

---

## 14. Evidencia de prueba end-to-end (`scripts/test-backup-restore.sh`)

Ejecutada realmente en el host usando contenedores `postgres:18` efímeros (`--network none`, nombres exclusivos `traza-f33-*`, cero interacción con `repo-inventario-db-1`) y binarios reales `age`/`age-keygen` (vía helper Alpine efímero eliminado automáticamente en `trap` al no estar `age` preinstalado en Windows):

- **Contenedor fuente efímero:** `traza-f33-e2e-src-20261208164734_407` (`--network none`), base sintética `traza_src_test_*` con `public.schema_migrations` (3 versiones) y tabla sintética `public.synthetic_trace` (3 registros).
- **Firma sintética original:** `3:375.500:SYN-LOT-001,SYN-LOT-002,SYN-LOT-003`.
- **Backup cifrado (`backup-prod.sh --mode test-local`):** generó `.dump.age`, `.dump.age.sha256` y `.manifest.json`; verificado **0 archivos `.dump` planos residuales** y **0 secretos en logs/manifiesto**.
- **Restauración real (`restore-verify.sh`):** verificó SHA-256, manifiesto, descifrado `age`, `pg_restore --list`, restauró en contenedor efímero independiente `traza-f33-restore-*` (`traza_restore_test_*`) y confirmó coincidencia exacta: **`3:375.500:SYN-LOT-001,SYN-LOT-002,SYN-LOT-003`** (`E2E_EXIT=0`, 40 s).

---

## 15. Pruebas negativas y unitarias ejecutadas

- **Pruebas negativas E2E (`scripts/test-backup-restore.sh` — 10/10 aserciones PASS):**
  1. Archivo `.dump.age` manipulado (1 byte alterado) -> rechazado por SHA-256 (`exit != 0`).
  2. Clave privada `age` equivocada -> rechazado en descifrado (`exit != 0`).
  3. Destinos prohibidos (`trazabilidad_prod`, `otra_base_real`), falta de `--confirm-disposable-test` y host remoto (`--host 10.0.0.10`) -> todos bloqueados antes de Docker (`exit != 0`).
  4. Falta de `BACKUP_AGE_RECIPIENT` y modo `prod` sin `OFFSITE_TARGET` -> rechazados (`exit != 0`).
  5. Contenedor DB inexistente -> fallo limpio sin dumps residuales (`exit != 0`).
  6. Payload no-PostgreSQL con SHA-256 y cifrado `age` válidos -> rechazado en `pg_restore --list` con limpieza garantizada (`exit != 0`).
- **Pruebas automatizadas del validador Expand-and-Contract:**
  - `npm test` (`node:test`): **90 / 90 PASS** (incluyendo los 6 bloques nuevos de `tests/unit/migrations-policy.test.js`).
  - `jest tests/jest/migrations-policy.test.js --coverage`: **3 / 3 PASS**, cobertura en `scripts/check-migrations-policy.js` **`94.32 %` líneas / `100 %` funciones / `82.4 %` ramas**.
  - `npm run check`, `prettier --check`, `bash -n` (3 scripts) y `node scripts/check-migrations-policy.js`: **OK**.

---

## 16. Propuesta de automatización systemd (deshabilitada)

Plantillas creadas sin habilitar ni instalar en ningún servidor:
- `deploy/systemd/traza-backup.service` (`Type=oneshot`, `UMask=0077`, `NoNewPrivileges=yes`, `PrivateTmp=yes`, `ProtectSystem=strict`, lee `/etc/traza-agricola/backup.env` fuera de Git).
- `deploy/systemd/traza-backup.timer` (`OnCalendar=*-*-* 02:30:00 UTC`, `RandomizedDelaySec=15m`, `Persistent=true`).
- No se creó ningún `schedule` en GitHub Actions para backups reales.

---

## 17. RPO y RTO propuestos (`PROPUESTA PROVISIONAL — NO APROBADA`)

- **RPO propuesto:** **24 horas** (respaldo diario automatizado + respaldo obligatorio previo a cada despliegue/migración).
- **RTO propuesto:** **4 horas** (descarga desde offsite, verificación SHA-256, descifrado con clave privada custodiada fuera del host, `pg_restore` y smoke tests).
- Ambos objetivos permanecen como **propuestas pendientes de ratificación del propietario**.

---

## 18. Riesgos y dependencias externas

1. **Almacenamiento externo (`rclone`) y proveedor cloud:** aún no seleccionados; el modo `prod` de `backup-prod.sh` fallará cerrado hasta provisionarlos.
2. **Custodia de clave privada `age`:** debe generarse y custodiarse fuera del VPS productivo y fuera de Git.
3. **Política GFS y RPO/RTO:** requieren aprobación del propietario antes de habilitar borrado programado remoto o activar `traza-backup.timer`.
4. **Limitación del análisis estático SQL:** `check-migrations-policy.js` complementa, pero no sustituye, la revisión manual en PR ni el soporte futuro de `CREATE INDEX CONCURRENTLY` fuera de transacción.
5. **Pendiente de integración CI:** commit, PR y verificación en GitHub Actions + SonarCloud (después de revisión técnica de esta fase).

---

## 19. Estado de protecciones

Verificado al cierre de Fase 33:
- `wt-sprint03-fase33-backup-migrations`: `HEAD = ffeeb333b2d09e61f20e727ab6850d9642552974` (`detached HEAD`), `STAGED = 0`, cero commits, cero push, cero PR, cero tags ni Releases.
- Migraciones históricas `migrations/001`–`008`: **0 archivos modificados**.
- `main` (`github/main`): intacto en `ffeeb333b2d09e61f20e727ab6850d9642552974`.
- `repo-inventario`: intacto en `402ae50533b8d40f31a10221f9af29ba2ece07f6` (`STAGED = 0`, remoto `origin -> all-refs.bundle`, `.env` sin leer ni copiar) y los 6 worktrees anteriores intactos.
- Contenedores permanentes `repo-inventario-app-1`, `repo-inventario-db-1` y `repo-inventario-redis-1`: activos y saludables (`healthy`), sin contenedores ni imágenes temporales residuales (`traza-f33-*` todos eliminados por `trap`).
