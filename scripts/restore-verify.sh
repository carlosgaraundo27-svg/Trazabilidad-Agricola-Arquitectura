#!/usr/bin/env bash
# ==============================================================================
# TRAZA — Restauración verificada en contenedor PostgreSQL 18 efímero (Fase 33)
# ==============================================================================
# PROHIBIDO restaurar sobre una base de datos viva o productiva.
# Este script:
#   1. Rechaza nombres de base que no cumplan `^traza_restore_test_[a-z0-9_]+$`.
#   2. Rechaza destinos remotos y exige confirmación explícita `--confirm-disposable-test`.
#   3. Verifica integridad SHA-256 y validez del manifiesto JSON.
#   4. Descifra mediante `age` en directorio temporal con `umask 077`.
#   5. Valida el archivo custom con `pg_restore --list`.
#   6. Inicia un contenedor PostgreSQL 18 efímero con `--network none` y espera
#      readiness TCP (`pg_isready -h 127.0.0.1 -p 5432`) + `SELECT 1`.
#   7. Restaura con `pg_restore --exit-on-error --single-transaction`, ejecuta
#      consultas de verificación y destruye contenedor y temporales en `trap`.
# ==============================================================================

set -euo pipefail
umask 077

BACKUP_FILE=""
VERIFY_DB="${VERIFY_DB:-}"
CONFIRM_TEST="${RESTORE_CONFIRM_TEST:-}"
PG_IMAGE="${PG_IMAGE:-postgres:18}"
DOCKER_BIN="${DOCKER_BIN:-docker}"
VERIFY_USER="restore_verify"
EXPECT_SCHEMAS="${EXPECT_SCHEMAS:-0}"
VERIFY_SQL="${VERIFY_SQL:-}"
RESTORE_HOST="${RESTORE_HOST:-}"

while [ "$#" -gt 0 ]; do
  case "$1" in
    --confirm-disposable-test)
      CONFIRM_TEST="yes-disposable"
      shift
      ;;
    --verify-db)
      [ "$#" -ge 2 ] || { echo "Falta argumento para --verify-db" >&2; exit 1; }
      VERIFY_DB="$2"
      shift 2
      ;;
    --verify-db=*)
      VERIFY_DB="${1#*=}"
      shift
      ;;
    --expect-schemas)
      [ "$#" -ge 2 ] || { echo "Falta argumento para --expect-schemas" >&2; exit 1; }
      EXPECT_SCHEMAS="$2"
      shift 2
      ;;
    --verify-sql)
      [ "$#" -ge 2 ] || { echo "Falta argumento para --verify-sql" >&2; exit 1; }
      VERIFY_SQL="$2"
      shift 2
      ;;
    --host)
      [ "$#" -ge 2 ] || { echo "Falta argumento para --host" >&2; exit 1; }
      RESTORE_HOST="$2"
      shift 2
      ;;
    -*)
      echo "Opción no reconocida: $1" >&2
      exit 1
      ;;
    *)
      [ -z "$BACKUP_FILE" ] || { echo "Solo se acepta un archivo de respaldo" >&2; exit 1; }
      BACKUP_FILE="$1"
      shift
      ;;
  esac
done

json_escape() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\t/\\t/g' | tr '\n\r' '  '
}

log() {
  local level="$1"
  local msg
  msg="$(json_escape "$2")"
  printf '{"ts":"%s","component":"restore-verify","level":"%s","msg":"%s"}\n' \
    "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" "$level" "$msg"
}

fail() {
  log "error" "$1" >&2
  exit 1
}

# Guardas obligatorias contra restauraciones peligrosas
if [ -n "${RESTORE_HOST:-}" ] || [ -n "${PGHOST:-}" ] || [ -n "${DATABASE_URL:-}" ]; then
  fail "Bloqueo de seguridad: no se permiten servidores remotos, PGHOST ni DATABASE_URL; la verificación solo opera sobre un contenedor efímero aislado (--network none)"
fi
unset PGHOST PGPORT PGDATABASE PGUSER PGPASSWORD PGPASSFILE DATABASE_URL

if [ "$CONFIRM_TEST" != "yes-disposable" ]; then
  fail "Bloqueo de seguridad: falta confirmación explícita (--confirm-disposable-test o RESTORE_CONFIRM_TEST=yes-disposable)"
fi

[ -n "$VERIFY_DB" ] || VERIFY_DB="traza_restore_test_$(date -u +%Y%m%d_%H%M%S)"

case "$VERIFY_DB" in
  *prod*|*production*|trazabilidad|postgres|template0|template1)
    fail "Bloqueo de seguridad: nombre de base prohibido (${VERIFY_DB})"
    ;;
esac

if [[ ! "$VERIFY_DB" =~ ^traza_restore_test_[a-z0-9_]+$ ]]; then
  fail "Bloqueo de seguridad: VERIFY_DB debe seguir el patrón descartable traza_restore_test_<sufijo> (recibido: ${VERIFY_DB})"
fi

[ -n "$BACKUP_FILE" ] || fail "Indique la ruta al archivo de respaldo cifrado (.dump.age)"
[ -f "$BACKUP_FILE" ] || fail "Archivo de respaldo no encontrado: ${BACKUP_FILE}"
[[ "$BACKUP_FILE" == *.dump.age ]] || fail "Extensión no soportada: se exige artefacto cifrado .dump.age"

command -v "$DOCKER_BIN" >/dev/null 2>&1 || fail "docker CLI no disponible"
command -v sha256sum >/dev/null 2>&1 || fail "sha256sum no disponible"
command -v age >/dev/null 2>&1 || fail "age no está instalado en PATH"

[ -n "${BACKUP_AGE_IDENTITY:-}" ] && [ -f "$BACKUP_AGE_IDENTITY" ] && [ -s "$BACKUP_AGE_IDENTITY" ] || \
  fail "Bloqueo de seguridad: BACKUP_AGE_IDENTITY inexistente o vacío"

SHA_FILE="${BACKUP_FILE}.sha256"
[ -f "$SHA_FILE" ] || fail "Archivo de checksum SHA-256 ausente: ${SHA_FILE}"

MANIFEST_FILE="${BACKUP_FILE%.dump.age}.manifest.json"
[ -f "$MANIFEST_FILE" ] || fail "Manifiesto JSON ausente: ${MANIFEST_FILE}"

# 1. Integridad SHA-256
log "info" "Verificando checksum SHA-256 de $(basename "$BACKUP_FILE")"
(cd "$(dirname "$BACKUP_FILE")" && sha256sum -c "$(basename "$SHA_FILE")") >/dev/null || \
  fail "Checksum SHA-256 inválido o archivo manipulado: ${BACKUP_FILE}"

EXPECTED_SHA="$(awk '{print $1}' "$SHA_FILE")"

# 2. Validación de manifiesto JSON (sin exponer secretos)
ACTUAL_BYTES="$(wc -c < "$BACKUP_FILE" | tr -d '[:space:]')"
if command -v node >/dev/null 2>&1; then
  node -e '
    const fs = require("node:fs");
    const m = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const expectedSha = process.argv[2];
    const expectedName = process.argv[3];
    const actualBytes = Number(process.argv[4]);
    if (m.encryption !== "age" || m.format !== "pg_dump-custom") {
      throw new Error("Formato o cifrado no válido en manifiesto");
    }
    if (m.sha256 !== expectedSha) {
      throw new Error("SHA-256 del manifiesto no coincide con .sha256");
    }
    if (m.artifact_filename !== expectedName) {
      throw new Error("artifact_filename del manifiesto no coincide");
    }
    if (m.artifact_size_bytes !== actualBytes) {
      throw new Error("artifact_size_bytes del manifiesto no coincide con el archivo");
    }
  ' "$MANIFEST_FILE" "$EXPECTED_SHA" "$(basename "$BACKUP_FILE")" "$ACTUAL_BYTES" || \
    fail "Manifiesto JSON inválido o incoherente: ${MANIFEST_FILE}"
else
  grep -q "\"sha256\": \"${EXPECTED_SHA}\"" "$MANIFEST_FILE" || \
    fail "SHA-256 del manifiesto no coincide con ${SHA_FILE}"
fi

TMP_DIR="$(mktemp -d)"
chmod 700 "$TMP_DIR"
DECRYPTED_DUMP="${TMP_DIR}/verified.dump"
CONTAINER_NAME="traza-f33-restore-$(date -u +%s)-$$"
EPHEMERAL_PASS="$(od -An -tx1 -N 24 /dev/urandom 2>/dev/null | tr -d ' \n' || printf 'ephemeral_%s_%s' "$$" "$(date -u +%s)")"

cleanup() {
  "$DOCKER_BIN" rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT
trap 'fail "Restauración interrumpida por señal (INT/TERM)"' INT TERM

# 3. Descifrado mediante age
log "info" "Descifrando artefacto mediante age en directorio temporal restringido"
age -d -i "$BACKUP_AGE_IDENTITY" -o "$DECRYPTED_DUMP" "$BACKUP_FILE" || \
  fail "Fallo al descifrar ${BACKUP_FILE} (clave equivocada o archivo corrupto)"
[ -s "$DECRYPTED_DUMP" ] || fail "El dump descifrado está vacío"

# 4. Contenedor efímero PostgreSQL 18 aislado (--network none, sin puertos)
log "info" "Iniciando contenedor efímero aislado ${CONTAINER_NAME} (--network none)"
"$DOCKER_BIN" run -d --rm --name "$CONTAINER_NAME" \
  --network none \
  -e POSTGRES_USER="$VERIFY_USER" \
  -e POSTGRES_PASSWORD="$EPHEMERAL_PASS" \
  -e POSTGRES_DB="$VERIFY_DB" \
  "$PG_IMAGE" >/dev/null

# Espera determinista TCP (-h 127.0.0.1 -p 5432) + SELECT 1 (corrección PR #17)
READY=0
for _ in $(seq 1 35); do
  if "$DOCKER_BIN" exec "$CONTAINER_NAME" pg_isready -h 127.0.0.1 -p 5432 -U "$VERIFY_USER" -d "$VERIFY_DB" >/dev/null 2>&1; then
    if "$DOCKER_BIN" exec "$CONTAINER_NAME" psql -h 127.0.0.1 -p 5432 -U "$VERIFY_USER" -d "$VERIFY_DB" -tAc "SELECT 1;" >/dev/null 2>&1; then
      READY=1
      break
    fi
  fi
  sleep 1
done
[ "$READY" -eq 1 ] || fail "El contenedor efímero PostgreSQL 18 no respondió a tiempo por TCP"

# 5. Validar estructura del dump con pg_restore --list
log "info" "Validando tabla de contenidos del archivo con pg_restore --list"
TOC_LINES="$("$DOCKER_BIN" exec -i "$CONTAINER_NAME" pg_restore --list < "$DECRYPTED_DUMP" | wc -l | tr -d '[:space:]')"
[[ "$TOC_LINES" =~ ^[0-9]+$ ]] && [ "$TOC_LINES" -ge 1 ] || \
  fail "El archivo descifrado no es un respaldo custom válido de PostgreSQL"

# 6. Restauración efectiva en base descartable
log "info" "Restaurando respaldo en base descartable ${VERIFY_DB}"
"$DOCKER_BIN" exec -i "$CONTAINER_NAME" \
  pg_restore -h 127.0.0.1 -p 5432 -U "$VERIFY_USER" -d "$VERIFY_DB" \
  --no-owner --no-privileges --exit-on-error --single-transaction \
  < "$DECRYPTED_DUMP"

# 7. Consultas de verificación posteriores
MIGRATIONS_COUNT="$("$DOCKER_BIN" exec "$CONTAINER_NAME" \
  psql -h 127.0.0.1 -p 5432 -U "$VERIFY_USER" -d "$VERIFY_DB" -tAc \
  "SELECT count(*) FROM public.schema_migrations;" | tr -d '[:space:]')"
[[ "$MIGRATIONS_COUNT" =~ ^[0-9]+$ ]] && [ "$MIGRATIONS_COUNT" -ge 1 ] || \
  fail "Verificación fallida: public.schema_migrations vacía o ausente"

if [ "$EXPECT_SCHEMAS" -gt 0 ]; then
  SCHEMAS_COUNT="$("$DOCKER_BIN" exec "$CONTAINER_NAME" \
    psql -h 127.0.0.1 -p 5432 -U "$VERIFY_USER" -d "$VERIFY_DB" -tAc \
    "SELECT count(DISTINCT table_schema) FROM information_schema.tables WHERE table_schema IN ('access','producers','harvest','intake','traceability','quality','publication','inventory','logistics');" | tr -d '[:space:]')"
  [[ "$SCHEMAS_COUNT" =~ ^[0-9]+$ ]] && [ "$SCHEMAS_COUNT" -eq "$EXPECT_SCHEMAS" ] || \
    fail "Verificación fallida: esperados ${EXPECT_SCHEMAS} esquemas de dominio, encontrados ${SCHEMAS_COUNT:-0}"
fi

if [ -n "$VERIFY_SQL" ]; then
  SQL_OUT="$("$DOCKER_BIN" exec "$CONTAINER_NAME" \
    psql -h 127.0.0.1 -p 5432 -U "$VERIFY_USER" -d "$VERIFY_DB" -v ON_ERROR_STOP=1 -tAc "$VERIFY_SQL")"
  log "info" "Consulta de verificación SQL ejecutada: resultado=${SQL_OUT}"
fi

log "info" "Restauración verificada OK (db=${VERIFY_DB}, toc_lines=${TOC_LINES}, schema_migrations=${MIGRATIONS_COUNT})"
