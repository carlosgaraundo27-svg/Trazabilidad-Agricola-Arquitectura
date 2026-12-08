# Política Formal de Migraciones SQL Compatibles (*Expand-and-Contract*)

- **Proyecto:** TRAZA — Trazabilidad Agrícola
- **Alcance:** Todos los archivos SQL en `migrations/` ejecutados por [scripts/migrate.js](../../scripts/migrate.js)
- **Validador automatizado:** [scripts/check-migrations-policy.js](../../scripts/check-migrations-policy.js) (ejecutado en [.github/workflows/ci.yml](../../.github/workflows/ci.yml))

---

## 1. Principio Rector de Integridad

`scripts/migrate.js` aplica migraciones `NNN_*.up.sql` únicamente hacia adelante dentro de una transacción con bloqueo exclusivo en `public.schema_migrations`.

> **Regla inquebrantable:** Las migraciones ya integradas en `main` (`001`–`008` y posteriores) son **inmutables**. Un rollback de contenedor de aplicación nunca debe intentar revertir el esquema ni restaurar automáticamente PostgreSQL sobre datos vivos. Toda migración nueva debe permitir la convivencia entre la versión desplegada `N-1` y la nueva versión `N`.

---

## 2. Fase EXPAND (flujo ordinario)

Las migraciones nuevas deben priorizar operaciones aditivas compatibles con `N-1`:
- Crear tablas nuevas, vistas o índices seguros.
- Añadir columnas inicialmente compatibles (`NULL` o `DEFAULT` seguro).
- Incorporar restricciones nuevas compatibles con datos existentes (usando `NOT VALID` + `VALIDATE CONSTRAINT` cuando haya tablas activas).
- Mantener convivencia de lectura/escritura entre backend anterior (`N-1`) y nuevo (`N`).
- Evitar modificar o eliminar estructuras que aún puedan ser consumidas por instancias desplegadas.

---

## 3. Fase CONTRACT (prohibida por defecto)

Quedan prohibidas por defecto en el flujo ordinario de CI las operaciones potencialmente destructivas o incompatibles con `N-1`:
- `DROP TABLE`, `DROP COLUMN`, `DROP CONSTRAINT`
- `RENAME COLUMN`, `RENAME TABLE`
- `ALTER COLUMN ... TYPE` incompatible
- `SET NOT NULL` sin backfill ni validación previa
- `TRUNCATE` de datos (nota: los triggers de inmutabilidad `BEFORE TRUNCATE` no son `TRUNCATE` de datos)

Una migración CONTRACT **solo** puede autorizarse si se cumplen **todas** estas precondiciones:
1. La migración EXPAND previa ya fue integrada.
2. El código nuevo está desplegado y verificado.
3. Se comprobó que ningún proceso o réplica anterior utiliza la estructura obsoleta.
4. Existe un respaldo cifrado reciente y verificado (`scripts/backup-prod.sh` + `scripts/restore-verify.sh`).
5. Existe aprobación explícita documentada mediante ADR o ticket.
6. La ejecución se planifica de forma controlada fuera del flujo automático ordinario.

Marcador obligatorio en cabecera del archivo SQL de fase CONTRACT (validado estrictamente en CI; ninguna variable de entorno sustituye esta aprobación):

```sql
-- contract-approved: ticket=ADR-015 | approver=arquitectura | date=2026-12-08 | backup-verified=sha256:ref-respaldo
```

---

## 4. Limitaciones del Análisis Estático

El validador `scripts/check-migrations-policy.js` elimina comentarios SQL (`--`, `/* ... */`) y literales de texto (`'...'`) antes de inspeccionar patrones destructivos y rechaza migraciones vacías o modificaciones de archivos históricos. Sin embargo, el análisis estático **no detecta** todos los cambios semánticamente incompatibles (por ejemplo, alteraciones lógicas dentro de funciones PL/pgSQL, cambios de reglas `CHECK`, permisos `GRANT/REVOKE` o bloqueos por volumen de datos). La revisión manual por pares es obligatoria para toda migración.
