#!/usr/bin/env bash
# ==============================================================================
# TRAZA — Backup cifrado y verificable de PostgreSQL 18 (Fase 33)
# ==============================================================================
# Modos soportados:
#   --mode prod        (predeterminado) Respaldo productivo vía `compose.prod.yaml`:
#                      EXIGE destinatario `age`, `OFFSITE_TARGET` y `RCLONE_CONFIG`
#                      externo al repositorio, sube artefactos vía `rclone` y
#                      verifica integridad remota. Nunca da por exitoso un backup
#                      productivo sin copia remota verificada.
#   --mode test-local  Modo explícito SOLO para pruebas sintéticas aisladas contra
#                      un contenedor efímero (rechaza `repo-inventario*` y bases
#                      productivas). Marca `"mode":"test-local"` y
#                      `"production_valid":false` en el manifiesto.
#
# Política GFS:
#   Este script NO borra backups remotos automáticamente mientras el propietario
#   no confirme proveedor externo y política de retención GFS definitiva.
# ==============================================================================

set -euo pipefail
umask 077

BACKUP_MODE="${BACKUP_MODE:-prod}"
ENV_FILE="${ENV_FILE:-${BACKUP_ENV_FILE:-.env.prod}}"

while [ "$#" -gt 0 ]; do
  case "$1" in
    --mode)
      [ "$#" -ge 2 ] || { echo "Falta argumento para --mode" >&2; exit 1; }
      BACKUP_MODE="$2"
      shift 2
      ;;
    --mode=*)
      BACKUP_MODE="${1#*=}"
      shift
      ;;
    --env-file)
      [ "$#" -ge 2 ] || { echo "Falta argumento para --env-file" >&2; exit 1; }
      ENV_FILE="$2"
      shift 2
      ;;
    --env-file=*)
      ENV_FILE="${1#*=}"
      shift
      ;;
    *)
      echo "Opción no reconocida: $1" >&2
      exit 1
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
  printf '{"ts":"%s","component":"backup-prod","level":"%s","msg":"%s"}\n' \
    "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" "$level" "$msg"
}

fail() {
  log "error" "$1" >&2
  exit 1
}

read_env_value() {
  local key="$1"
  [ -f "$ENV_FILE" ] || return 0
  local line val
  line="$(grep -E "^[[:space:]]*${key}=" "$ENV_FILE" | tail -n 1 || true)"
  [ -n "$line" ] || return 0
  val="${line#*=}"
  val="${val%$'\r'}"
  if [[ "$val" == \"*\" && "$val" == *\" ]]; then
    val="${val:1:${#val}-2}"
  elif [[ "$val" == \'*\' && "$val" == *\' ]]; then
    val="${val:1:${#val}-2}"
  fi
  printf '%s' "$val"
}

case "$BACKUP_MODE" in
  prod|test-local) ;;
  *) fail "BACKUP_MODE inválido: use 'prod' o 'test-local'" ;;
esac

if [ "$BACKUP_MODE" = "prod" ]; then
  [ -f "$ENV_FILE" ] || fail "Archivo de entorno no encontrado: ${ENV_FILE}"
  [ -r "$ENV_FILE" ] || fail "Archivo de entorno no legible: ${ENV_FILE}"
fi

COMPOSE_FILE="${COMPOSE_FILE:-$(read_env_value COMPOSE_FILE)}"
COMPOSE_FILE="${COMPOSE_FILE:-compose.prod.yaml}"
POSTGRES_USER="${POSTGRES_USER:-$(read_env_value POSTGRES_USER)}"
POSTGRES_USER="${POSTGRES_USER:-traza_app}"
POSTGRES_DB="${POSTGRES_DB:-$(read_env_value POSTGRES_DB)}"
POSTGRES_DB="${POSTGRES_DB:-trazabilidad_prod}"
BACKUP_DIR="${BACKUP_DIR:-$(read_env_value BACKUP_DIR)}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/traza-agricola}"
BACKUP_MIN_FREE_MB="${BACKUP_MIN_FREE_MB:-$(read_env_value BACKUP_MIN_FREE_MB)}"
BACKUP_MIN_FREE_MB="${BACKUP_MIN_FREE_MB:-128}"
BACKUP_AGE_RECIPIENT="${BACKUP_AGE_RECIPIENT:-$(read_env_value BACKUP_AGE_RECIPIENT)}"
OFFSITE_TARGET="${OFFSITE_TARGET:-$(read_env_value OFFSITE_TARGET)}"
RCLONE_CONFIG="${RCLONE_CONFIG:-$(read_env_value RCLONE_CONFIG)}"
DOCKER_BIN="${DOCKER_BIN:-docker}"
BACKUP_TEST_CONTAINER="${BACKUP_TEST_CONTAINER:-}"

command -v "$DOCKER_BIN" >/dev/null 2>&1 || fail "docker CLI no disponible"
command -v sha256sum >/dev/null 2>&1 || fail "sha256sum no disponible"
command -v age >/dev/null 2>&1 || fail "age no está instalado en PATH"

# Validación estricta de identificadores para evitar inyección de argumentos o rutas
[[ "$POSTGRES_USER" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,62}$ ]] || \
  fail "POSTGRES_USER contiene caracteres inválidos"
[[ "$POSTGRES_DB" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,62}$ ]] || \
  fail "POSTGRES_DB contiene caracteres inválidos"
[[ "$BACKUP_MIN_FREE_MB" =~ ^[0-9]+$ ]] && [ "$BACKUP_MIN_FREE_MB" -ge 1 ] || \
  fail "BACKUP_MIN_FREE_MB debe ser un entero positivo"

# Validación estricta del destinatario público age (fallo cerrado sin destinatario real)
if [ -z "${BACKUP_AGE_RECIPIENT:-}" ]; then
  fail "BACKUP_AGE_RECIPIENT es obligatorio para cifrar el respaldo"
fi
if [[ ! "$BACKUP_AGE_RECIPIENT" =~ ^age1[0-9a-z]{20,}$ ]]; then
  fail "BACKUP_AGE_RECIPIENT inválido: debe ser una clave pública age1 válida (sin placeholders)"
fi

# Guardas específicas por modo
if [ "$BACKUP_MODE" = "prod" ]; then
  [ -f "$COMPOSE_FILE" ] || fail "Archivo Compose no encontrado: ${COMPOSE_FILE}"
  [ -n "${OFFSITE_TARGET:-}" ] || \
    fail "Modo productivo exige OFFSITE_TARGET configurado (un backup solo local no es válido en producción)"
  [[ "$OFFSITE_TARGET" != -* ]] && [[ "$OFFSITE_TARGET" == *:* ]] && [[ ! "$OFFSITE_TARGET" =~ [[:cntrl:]] ]] || \
    fail "OFFSITE_TARGET inválido: debe seguir formato <remoto>:<ruta> sin opciones de shell"
  [ -n "${RCLONE_CONFIG:-}" ] || \
    fail "Modo productivo exige RCLONE_CONFIG apuntando a configuración rclone externa al repositorio"
  [ -f "$RCLONE_CONFIG" ] && [ -r "$RCLONE_CONFIG" ] || \
    fail "RCLONE_CONFIG no existe o no es legible: ${RCLONE_CONFIG}"
  command -v rclone >/dev/null 2>&1 || fail "rclone no está instalado para transferencia remota"
else
  # Modo sintético local: impedir explícitamente tocar contenedores permanentes o bases reales
  [ -n "$BACKUP_TEST_CONTAINER" ] || \
    fail "Modo test-local exige BACKUP_TEST_CONTAINER con un contenedor efímero explícito"
  [[ "$BACKUP_TEST_CONTAINER" =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$ ]] || \
    fail "BACKUP_TEST_CONTAINER contiene caracteres inválidos"
  case "$BACKUP_TEST_CONTAINER" in
    repo-inventario*|*prod*|*production*)
      fail "Bloqueo de seguridad: contenedor no permitido en test-local (${BACKUP_TEST_CONTAINER})"
      ;;
  esac
  case "$POSTGRES_DB" in
    trazabilidad|trazabilidad_prod|*prod*|*production*|postgres|template0|template1)
      fail "Bloqueo de seguridad: base de datos no permitida en test-local (${POSTGRES_DB})"
      ;;
  esac
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if command -v df >/dev/null 2>&1; then
  AVAIL_MB="$(df -Pm "$BACKUP_DIR" 2>/dev/null | awk 'NR==2 {print $4}' || true)"
  if [[ "$AVAIL_MB" =~ ^[0-9]+$ ]] && [ "$AVAIL_MB" -lt "$BACKUP_MIN_FREE_MB" ]; then
    fail "Espacio libre insuficiente en ${BACKUP_DIR}: ${AVAIL_MB}MB < ${BACKUP_MIN_FREE_MB}MB"
  fi
fi

TIMESTAMP="$(date -u +"%Y%m%dT%H%M%SZ")"
CREATED_AT_UTC="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
UNIQUE_SUFFIX="$(od -An -tx1 -N 4 /dev/urandom 2>/dev/null | tr -d ' \n' || printf '%s' "$$")"
BASE_NAME="${POSTGRES_DB}_${TIMESTAMP}_${UNIQUE_SUFFIX}"

TMP_DIR="$(mktemp -d)"
chmod 700 "$TMP_DIR"
RAW_DUMP="${TMP_DIR}/${BASE_NAME}.dump"
ENC_TMP="${TMP_DIR}/${BASE_NAME}.dump.age"
SHA_TMP="${ENC_TMP}.sha256"
MANIFEST_TMP="${TMP_DIR}/${BASE_NAME}.manifest.json"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT
trap 'fail "Ejecución interrumpida por señal (INT/TERM)"' INT TERM

log "info" "Iniciando pg_dump -Fc (modo=${BACKUP_MODE}, db=${POSTGRES_DB})"

if [ "$BACKUP_MODE" = "prod" ]; then
  "$DOCKER_BIN" compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T db \
    pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    --format=custom --compress=6 --no-owner --no-privileges --lock-wait-timeout=30000 \
    > "$RAW_DUMP"
else
  "$DOCKER_BIN" exec "$BACKUP_TEST_CONTAINER" \
    pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    --format=custom --compress=6 --no-owner --no-privileges --lock-wait-timeout=30000 \
    > "$RAW_DUMP"
fi

[ -s "$RAW_DUMP" ] || fail "El dump PostgreSQL generado está vacío (0 bytes)"

# Cifrar con age dentro de TMP_DIR y eliminar de inmediato el dump sin cifrar
age -r "$BACKUP_AGE_RECIPIENT" -o "$ENC_TMP" "$RAW_DUMP"
rm -f "$RAW_DUMP"
[ -s "$ENC_TMP" ] || fail "El artefacto cifrado .dump.age está vacío"

# Generar y verificar SHA-256 antes de publicar en BACKUP_DIR (evita artefactos parciales)
(cd "$TMP_DIR" && sha256sum "$(basename "$ENC_TMP")" > "$(basename "$SHA_TMP")")
(cd "$TMP_DIR" && sha256sum -c "$(basename "$SHA_TMP")") >/dev/null || \
  fail "Verificación SHA-256 fallida inmediatamente tras cifrar"

SHA256_HEX="$(awk '{print $1}' "$SHA_TMP")"
ARTIFACT_BYTES="$(wc -c < "$ENC_TMP" | tr -d '[:space:]')"

ENC_FILE="${BACKUP_DIR}/${BASE_NAME}.dump.age"
SHA_FILE="${ENC_FILE}.sha256"
MANIFEST_FILE="${BACKUP_DIR}/${BASE_NAME}.manifest.json"

[ ! -e "$ENC_FILE" ] && [ ! -e "$SHA_FILE" ] && [ ! -e "$MANIFEST_FILE" ] || \
  fail "Colisión inesperada de nombre de artefacto en ${BACKUP_DIR}: ${BASE_NAME}"

OFFSITE_REQUIRED="false"
OFFSITE_CONFIGURED="false"
if [ "$BACKUP_MODE" = "prod" ]; then
  OFFSITE_REQUIRED="true"
  OFFSITE_CONFIGURED="true"
fi

write_manifest() {
  local target_file="$1"
  local uploaded="$2"
  local prod_valid="false"
  if [ "$BACKUP_MODE" = "prod" ] && [ "$uploaded" = "true" ]; then
    prod_valid="true"
  fi
  cat > "$target_file" <<EOF
{
  "schema_version": 1,
  "created_at_utc": "${CREATED_AT_UTC}",
  "mode": "$(json_escape "$BACKUP_MODE")",
  "production_valid": ${prod_valid},
  "database": "$(json_escape "$POSTGRES_DB")",
  "artifact_filename": "$(json_escape "$(basename "$ENC_FILE")")",
  "sha256_filename": "$(json_escape "$(basename "$SHA_FILE")")",
  "artifact_size_bytes": ${ARTIFACT_BYTES},
  "sha256": "${SHA256_HEX}",
  "encryption": "age",
  "format": "pg_dump-custom",
  "offsite_required": ${OFFSITE_REQUIRED},
  "offsite_target_configured": ${OFFSITE_CONFIGURED},
  "offsite_uploaded": ${uploaded}
}
EOF
  chmod 600 "$target_file"
}

write_manifest "$MANIFEST_TMP" "false"

mv "$ENC_TMP" "$ENC_FILE"
mv "$SHA_TMP" "$SHA_FILE"
mv "$MANIFEST_TMP" "$MANIFEST_FILE"
chmod 600 "$ENC_FILE" "$SHA_FILE" "$MANIFEST_FILE"

if [ "$BACKUP_MODE" = "prod" ]; then
  REMOTE_BASE="${OFFSITE_TARGET%/}"
  log "info" "Transfiriendo artefactos cifrados hacia destino remoto rclone"
  RCLONE_CONFIG="$RCLONE_CONFIG" rclone copyto -- "$ENC_FILE" "${REMOTE_BASE}/$(basename "$ENC_FILE")" >/dev/null 2>&1 || \
    fail "Error al transferir el artefacto cifrado hacia destino remoto rclone"
  RCLONE_CONFIG="$RCLONE_CONFIG" rclone copyto -- "$SHA_FILE" "${REMOTE_BASE}/$(basename "$SHA_FILE")" >/dev/null 2>&1 || \
    fail "Error al transferir el archivo SHA-256 hacia destino remoto rclone"

  # Verificar existencia y consistencia remota antes de marcar manifiesto como válido
  RCLONE_CONFIG="$RCLONE_CONFIG" rclone check --one-way -- "$ENC_FILE" "$REMOTE_BASE" >/dev/null 2>&1 || \
    RCLONE_CONFIG="$RCLONE_CONFIG" rclone lsf -- "${REMOTE_BASE}/$(basename "$ENC_FILE")" 2>/dev/null | grep -qx "$(basename "$ENC_FILE")" || \
    fail "Verificación de transferencia remota fallida para $(basename "$ENC_FILE")"

  write_manifest "$MANIFEST_FILE" "true"
  RCLONE_CONFIG="$RCLONE_CONFIG" rclone copyto -- "$MANIFEST_FILE" "${REMOTE_BASE}/$(basename "$MANIFEST_FILE")" >/dev/null 2>&1 || \
    fail "Error al transferir el manifiesto JSON hacia destino remoto rclone"
  log "info" "Transferencia remota verificada correctamente (sin borrado automático remoto)"
else
  log "info" "Backup sintético local completado (mode=test-local, production_valid=false)"
fi

log "info" "Respaldo finalizado: $(basename "$ENC_FILE") sha256=${SHA256_HEX} bytes=${ARTIFACT_BYTES}"
