#!/usr/bin/env bash
# ==============================================================================
# TRAZA — Prueba End-to-End de Backup -> Cifrado age -> SHA-256 -> Restore (Fase 33)
# ==============================================================================
# Ejecuta en contenedores efímeros aislados (--network none, nombres exclusivos
# `traza-f33-*`, cero puertos publicados, cero volúmenes compartidos):
#   - Caso positivo E2E completo con verificación SQL de datos sintéticos recuperados.
#   - 6 casos negativos obligatorios:
#       1) Archivo cifrado manipulado (fallo SHA-256).
#       2) Clave privada age equivocada (fallo descifrado).
#       3) Destino no descartable / sin confirmación / host remoto bloqueado.
#       4) Falta de destinatario de cifrado y modo prod sin destino remoto.
#       5) Base de datos no disponible (limpieza garantizada).
#       6) Fallo durante restauración (archivo custom inválido tras descifrar).
#
# Limpia EXCLUSIVAMENTE los recursos creados por esta prueba en `trap cleanup EXIT`.
# ==============================================================================

set -euo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PG_IMAGE="${PG_IMAGE:-postgres:18}"
DOCKER_BIN="${DOCKER_BIN:-docker}"
RUN_ID="$(date -u +%Y%m%d%H%M%S)_$$"

WORK_DIR="$(mktemp -d)"
chmod 700 "$WORK_DIR"
SRC_CONTAINER="traza-f33-e2e-src-${RUN_ID}"
SRC_DB="traza_src_test_${RUN_ID}"
SRC_USER="traza_test_src"
SRC_PASS="EphemeralSrcPass_${RUN_ID}!"
AGE_HELPER_IMAGE=""

CREATED_CONTAINERS=()
CREATED_IMAGES=()

cleanup() {
  for c in "${CREATED_CONTAINERS[@]}"; do
    "$DOCKER_BIN" rm -f "$c" >/dev/null 2>&1 || true
  done
  for img in "${CREATED_IMAGES[@]}"; do
    "$DOCKER_BIN" rmi -f "$img" >/dev/null 2>&1 || true
  done
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

pass() { printf '[PASS] %s\n' "$1"; }
fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }

assert_fails() {
  local label="$1"
  shift
  local out_file="${WORK_DIR}/neg_out.log"
  if "$@" >"$out_file" 2>&1; then
    cat "$out_file" >&2
    fail "${label}: se esperaba fallo pero retornó código 0"
  fi
  pass "${label} (rechazado con código != 0)"
}

# Si `age` / `age-keygen` no están en el host (p. ej. Windows), construye helper Alpine efímero
# y lo elimina automáticamente al salir en `trap cleanup EXIT`.
setup_age_tools() {
  if command -v age >/dev/null 2>&1 && command -v age-keygen >/dev/null 2>&1; then
    printf '[INFO] Usando binarios nativos age / age-keygen del host\n'
    return 0
  fi

  printf '[INFO] age no instalado en host; preparando helper efímero Alpine (se eliminará en trap)\n'
  AGE_HELPER_IMAGE="traza-f33-age-helper:${RUN_ID}"
  mkdir -p "${WORK_DIR}/age-build" "${WORK_DIR}/bin"
  cat > "${WORK_DIR}/age-build/Dockerfile" <<'EOF'
FROM alpine:3.21
RUN apk add --no-cache age
EOF
  "$DOCKER_BIN" build -q -t "$AGE_HELPER_IMAGE" "${WORK_DIR}/age-build" >/dev/null
  CREATED_IMAGES+=("$AGE_HELPER_IMAGE")

  cat > "${WORK_DIR}/bin/age-keygen" <<EOF
#!/usr/bin/env bash
set -euo pipefail
OUT=""
while [ "\$#" -gt 0 ]; do
  case "\$1" in
    -o) OUT="\$2"; shift 2 ;;
    *) shift ;;
  esac
done
if [ -n "\$OUT" ]; then
  "$DOCKER_BIN" run --rm "$AGE_HELPER_IMAGE" age-keygen > "\$OUT"
else
  "$DOCKER_BIN" run --rm "$AGE_HELPER_IMAGE" age-keygen
fi
EOF
  chmod 700 "${WORK_DIR}/bin/age-keygen"

  cat > "${WORK_DIR}/bin/age" <<EOF
#!/usr/bin/env bash
set -euo pipefail
MODE="enc"
RECIPIENT=""
IDENTITY=""
OUT=""
IN=""
while [ "\$#" -gt 0 ]; do
  case "\$1" in
    -d) MODE="dec"; shift ;;
    -r) RECIPIENT="\$2"; shift 2 ;;
    -i) IDENTITY="\$2"; shift 2 ;;
    -o) OUT="\$2"; shift 2 ;;
    *) IN="\$1"; shift ;;
  esac
done
if [ "\$MODE" = "enc" ]; then
  "$DOCKER_BIN" run --rm -i "$AGE_HELPER_IMAGE" age -r "\$RECIPIENT" < "\$IN" > "\$OUT"
else
  KEY_CONTENT="\$(cat "\$IDENTITY")"
  "$DOCKER_BIN" run --rm -i -e AGE_KEY_CONTENT="\$KEY_CONTENT" "$AGE_HELPER_IMAGE" \
    sh -ec 'umask 077; printf "%s\n" "\$AGE_KEY_CONTENT" > /tmp/id.txt; exec age -d -i /tmp/id.txt' \
    < "\$IN" > "\$OUT"
fi
EOF
  chmod 700 "${WORK_DIR}/bin/age"
  export PATH="${WORK_DIR}/bin:${PATH}"
}

command -v "$DOCKER_BIN" >/dev/null 2>&1 || fail "docker CLI requerido"
command -v sha256sum >/dev/null 2>&1 || fail "sha256sum requerido"
setup_age_tools

# 1. Levantar contenedor PostgreSQL 18 efímero de origen (--network none, sin puertos)
printf '[INFO] Iniciando contenedor fuente efímero %s (--network none)\n' "$SRC_CONTAINER"
"$DOCKER_BIN" run -d --rm --name "$SRC_CONTAINER" \
  --network none \
  -e POSTGRES_USER="$SRC_USER" \
  -e POSTGRES_PASSWORD="$SRC_PASS" \
  -e POSTGRES_DB="$SRC_DB" \
  "$PG_IMAGE" >/dev/null
CREATED_CONTAINERS+=("$SRC_CONTAINER")

READY=0
for _ in $(seq 1 35); do
  if "$DOCKER_BIN" exec "$SRC_CONTAINER" pg_isready -h 127.0.0.1 -p 5432 -U "$SRC_USER" -d "$SRC_DB" >/dev/null 2>&1; then
    if "$DOCKER_BIN" exec "$SRC_CONTAINER" psql -h 127.0.0.1 -p 5432 -U "$SRC_USER" -d "$SRC_DB" -tAc "SELECT 1;" >/dev/null 2>&1; then
      READY=1
      break
    fi
  fi
  sleep 1
done
[ "$READY" -eq 1 ] || fail "Contenedor fuente PostgreSQL 18 no quedó listo"

# 2. Poblar esquema y datos sintéticos deterministas
"$DOCKER_BIN" exec -i "$SRC_CONTAINER" \
  psql -h 127.0.0.1 -p 5432 -U "$SRC_USER" -d "$SRC_DB" -v ON_ERROR_STOP=1 <<'SQL'
CREATE TABLE public.schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.schema_migrations(version) VALUES ('001'), ('002'), ('008');

CREATE TABLE public.synthetic_trace (
  id integer PRIMARY KEY,
  lot_code text NOT NULL UNIQUE,
  parcel_name text NOT NULL,
  quantity_kg numeric(10,3) NOT NULL
);
INSERT INTO public.synthetic_trace(id, lot_code, parcel_name, quantity_kg) VALUES
  (1, 'SYN-LOT-001', 'Parcela Norte Sintética', 120.250),
  (2, 'SYN-LOT-002', 'Parcela Centro Sintética', 155.000),
  (3, 'SYN-LOT-003', 'Parcela Sur Sintética', 100.250);
SQL

EXPECTED_SIGNATURE="$("$DOCKER_BIN" exec "$SRC_CONTAINER" \
  psql -h 127.0.0.1 -p 5432 -U "$SRC_USER" -d "$SRC_DB" -tAc \
  "SELECT count(*) || ':' || sum(quantity_kg) || ':' || string_agg(lot_code, ',' ORDER BY id) FROM public.synthetic_trace;" | tr -d '\r')"
printf '[INFO] Firma sintética original: %s\n' "$EXPECTED_SIGNATURE"

# 3. Generar clave age efímera solo para la prueba
mkdir -p "${WORK_DIR}/keys" "${WORK_DIR}/backups"
AGE_KEY_FILE="${WORK_DIR}/keys/test_identity.txt"
AGE_WRONG_KEY="${WORK_DIR}/keys/wrong_identity.txt"
age-keygen -o "$AGE_KEY_FILE" >/dev/null 2>&1
age-keygen -o "$AGE_WRONG_KEY" >/dev/null 2>&1
chmod 600 "$AGE_KEY_FILE" "$AGE_WRONG_KEY"
AGE_RECIPIENT="$(grep -E '^# public key:' "$AGE_KEY_FILE" | sed 's/^# public key:[[:space:]]*//' | tr -d '\r\n')"
[ -n "$AGE_RECIPIENT" ] || fail "No se pudo extraer la clave pública age"

# 4. CASO POSITIVO E2E: backup-prod.sh (--mode test-local) -> cifrado -> SHA-256 -> restore-verify.sh
BACKUP_LOG="${WORK_DIR}/backup_pos.log"
BACKUP_MODE="test-local" \
BACKUP_TEST_CONTAINER="$SRC_CONTAINER" \
POSTGRES_USER="$SRC_USER" \
POSTGRES_DB="$SRC_DB" \
BACKUP_DIR="${WORK_DIR}/backups" \
BACKUP_AGE_RECIPIENT="$AGE_RECIPIENT" \
bash "${SCRIPT_DIR}/backup-prod.sh" --mode test-local >"$BACKUP_LOG" 2>&1

ENC_FILE="$(find "${WORK_DIR}/backups" -maxdepth 1 -name "${SRC_DB}_*.dump.age" | head -n 1)"
[ -f "$ENC_FILE" ] || fail "No se creó el archivo cifrado .dump.age"
[ -f "${ENC_FILE}.sha256" ] || fail "No se creó el archivo .sha256"
MANIFEST_FILE="${ENC_FILE%.dump.age}.manifest.json"
[ -f "$MANIFEST_FILE" ] || fail "No se creó el manifiesto JSON"

# Verificar ausencia de dumps sin cifrar, production_valid=false y ausencia de secretos en logs/manifiesto
UNENCRYPTED_COUNT="$(find "${WORK_DIR}" -name '*.dump' | wc -l | tr -d '[:space:]')"
[ "$UNENCRYPTED_COUNT" -eq 0 ] || fail "Se encontraron ${UNENCRYPTED_COUNT} dumps sin cifrar remanentes"
grep -q '"production_valid": false' "$MANIFEST_FILE" || fail "El manifiesto de test-local debe marcar production_valid: false"
grep -q '"mode": "test-local"' "$MANIFEST_FILE" || fail "El manifiesto de test-local debe marcar mode: test-local"

if grep -qE "AGE-SECRET-KEY-|${SRC_PASS}" "$BACKUP_LOG" "$MANIFEST_FILE"; then
  fail "Se detectó salida sensible en logs o manifiesto"
fi
pass "Backup sintético cifrado con age, SHA-256 y manifiesto sin secretos ni dumps planos"

RESTORE_LOG="${WORK_DIR}/restore_pos.log"
VERIFY_QUERY="SELECT count(*) || ':' || sum(quantity_kg) || ':' || string_agg(lot_code, ',' ORDER BY id) FROM public.synthetic_trace;"
BACKUP_AGE_IDENTITY="$AGE_KEY_FILE" \
bash "${SCRIPT_DIR}/restore-verify.sh" \
  --confirm-disposable-test \
  --verify-db "traza_restore_test_${RUN_ID}" \
  --verify-sql "$VERIFY_QUERY" \
  "$ENC_FILE" >"$RESTORE_LOG" 2>&1

grep -q "resultado=${EXPECTED_SIGNATURE}" "$RESTORE_LOG" || {
  cat "$RESTORE_LOG" >&2
  fail "Los datos restaurados no coinciden con la firma original (${EXPECTED_SIGNATURE})"
}
pass "E2E positivo: restauración real y coincidencia exacta de datos sintéticos (${EXPECTED_SIGNATURE})"

# 5. CASO NEGATIVO 1: Archivo manipulado (corrupción de integridad SHA-256)
TAMPER_DIR="${WORK_DIR}/neg_tamper"
mkdir -p "$TAMPER_DIR"
cp "$ENC_FILE" "${ENC_FILE}.sha256" "$MANIFEST_FILE" "$TAMPER_DIR/"
TAMPER_ENC="${TAMPER_DIR}/$(basename "$ENC_FILE")"
printf 'X' >> "$TAMPER_ENC"
assert_fails "Negativo 1: archivo cifrado manipulado (SHA-256 inválido)" \
  env BACKUP_AGE_IDENTITY="$AGE_KEY_FILE" \
  bash "${SCRIPT_DIR}/restore-verify.sh" \
    --confirm-disposable-test \
    --verify-db "traza_restore_test_tamper_${RUN_ID}" \
    "$TAMPER_ENC"

# 6. CASO NEGATIVO 2: Clave privada equivocada
assert_fails "Negativo 2: clave privada age equivocada" \
  env BACKUP_AGE_IDENTITY="$AGE_WRONG_KEY" \
  bash "${SCRIPT_DIR}/restore-verify.sh" \
    --confirm-disposable-test \
    --verify-db "traza_restore_test_wrongkey_${RUN_ID}" \
    "$ENC_FILE"

# 7. CASO NEGATIVO 3: Destino no descartable / sin confirmación / host remoto
assert_fails "Negativo 3a: destino productivo trazabilidad_prod bloqueado" \
  env BACKUP_AGE_IDENTITY="$AGE_KEY_FILE" \
  bash "${SCRIPT_DIR}/restore-verify.sh" \
    --confirm-disposable-test \
    --verify-db "trazabilidad_prod" \
    "$ENC_FILE"

assert_fails "Negativo 3b: destino sin prefijo descartable bloqueado" \
  env BACKUP_AGE_IDENTITY="$AGE_KEY_FILE" \
  bash "${SCRIPT_DIR}/restore-verify.sh" \
    --confirm-disposable-test \
    --verify-db "otra_base_real" \
    "$ENC_FILE"

assert_fails "Negativo 3c: ausencia de --confirm-disposable-test bloqueada" \
  env BACKUP_AGE_IDENTITY="$AGE_KEY_FILE" \
  bash "${SCRIPT_DIR}/restore-verify.sh" \
    --verify-db "traza_restore_test_noconf_${RUN_ID}" \
    "$ENC_FILE"

assert_fails "Negativo 3d: servidor remoto (--host) bloqueado" \
  env BACKUP_AGE_IDENTITY="$AGE_KEY_FILE" \
  bash "${SCRIPT_DIR}/restore-verify.sh" \
    --confirm-disposable-test \
    --host "10.0.0.10" \
    --verify-db "traza_restore_test_remote_${RUN_ID}" \
    "$ENC_FILE"

# 8. CASO NEGATIVO 4: Falta destinatario de cifrado y modo prod sin destino remoto
assert_fails "Negativo 4a: backup sin BACKUP_AGE_RECIPIENT rechazado" \
  env BACKUP_MODE="test-local" \
    BACKUP_TEST_CONTAINER="$SRC_CONTAINER" \
    POSTGRES_USER="$SRC_USER" \
    POSTGRES_DB="$SRC_DB" \
    BACKUP_DIR="${WORK_DIR}/backups" \
    BACKUP_AGE_RECIPIENT="" \
  bash "${SCRIPT_DIR}/backup-prod.sh" --mode test-local

FAKE_PROD_ENV="${WORK_DIR}/fake_prod.env"
cat > "$FAKE_PROD_ENV" <<EOF
COMPOSE_FILE=${SCRIPT_DIR}/../compose.prod.yaml
BACKUP_AGE_RECIPIENT=${AGE_RECIPIENT}
OFFSITE_TARGET=
EOF
assert_fails "Negativo 4b: modo prod sin OFFSITE_TARGET rechazado" \
  env BACKUP_DIR="${WORK_DIR}/backups" \
  bash "${SCRIPT_DIR}/backup-prod.sh" --mode prod --env-file "$FAKE_PROD_ENV"

# 9. CASO NEGATIVO 5: Base de datos no disponible
assert_fails "Negativo 5: contenedor de base de datos no disponible" \
  env BACKUP_MODE="test-local" \
    BACKUP_TEST_CONTAINER="traza-f33-inexistente-${RUN_ID}" \
    POSTGRES_USER="$SRC_USER" \
    POSTGRES_DB="$SRC_DB" \
    BACKUP_DIR="${WORK_DIR}/backups" \
    BACKUP_AGE_RECIPIENT="$AGE_RECIPIENT" \
  bash "${SCRIPT_DIR}/backup-prod.sh" --mode test-local

# 10. CASO NEGATIVO 6: Fallo durante restauración (contenido no PostgreSQL con SHA-256 y age válidos)
BAD_DUMP_DIR="${WORK_DIR}/neg_corrupt_pg"
mkdir -p "$BAD_DUMP_DIR"
printf 'esto-no-es-un-archivo-pg-dump-valido\n' > "${BAD_DUMP_DIR}/raw.bin"
BAD_ENC="${BAD_DUMP_DIR}/bad_dump_20261208T000000Z.dump.age"
age -r "$AGE_RECIPIENT" -o "$BAD_ENC" "${BAD_DUMP_DIR}/raw.bin"
rm -f "${BAD_DUMP_DIR}/raw.bin"
(cd "$BAD_DUMP_DIR" && sha256sum "$(basename "$BAD_ENC")" > "$(basename "$BAD_ENC").sha256")
BAD_SHA="$(awk '{print $1}' "${BAD_ENC}.sha256")"
BAD_BYTES="$(wc -c < "$BAD_ENC" | tr -d '[:space:]')"
cat > "${BAD_ENC%.dump.age}.manifest.json" <<EOF
{
  "schema_version": 1,
  "created_at_utc": "2026-12-08T00:00:00Z",
  "mode": "test-local",
  "production_valid": false,
  "database": "traza_bad_test",
  "artifact_filename": "$(basename "$BAD_ENC")",
  "sha256_filename": "$(basename "$BAD_ENC").sha256",
  "artifact_size_bytes": ${BAD_BYTES},
  "sha256": "${BAD_SHA}",
  "encryption": "age",
  "format": "pg_dump-custom",
  "offsite_required": false,
  "offsite_target_configured": false,
  "offsite_uploaded": false
}
EOF
assert_fails "Negativo 6: fallo controlado en pg_restore --list / restauración con dump inválido" \
  env BACKUP_AGE_IDENTITY="$AGE_KEY_FILE" \
  bash "${SCRIPT_DIR}/restore-verify.sh" \
    --confirm-disposable-test \
    --verify-db "traza_restore_test_corrupt_${RUN_ID}" \
    "$BAD_ENC"

printf '[ALL_PASS] Prueba end-to-end backup -> age -> SHA-256 -> restore y 6 casos negativos completados.\n'
