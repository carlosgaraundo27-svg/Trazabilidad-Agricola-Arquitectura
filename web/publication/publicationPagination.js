/**
 * Calcula estado de paginación seguro para Publicación evitando solicitudes
 * duplicadas o navegación mientras existe una operación en vuelo o pendiente.
 */
export function computePublicationPagination({
  offset = 0,
  pageSize = 100,
  itemCount = 0,
  busy = false,
  loading = false,
  pending = null,
}) {
  const safeOffset = Math.max(0, Number.isFinite(offset) ? offset : 0);
  const blocked = Boolean(busy) || Boolean(loading) || Boolean(pending);
  const page = Math.floor(safeOffset / pageSize) + 1;
  return {
    page,
    blocked,
    canPrev: !blocked && safeOffset > 0,
    canNext: !blocked && itemCount === pageSize,
    prevOffset: Math.max(0, safeOffset - pageSize),
    nextOffset: safeOffset + pageSize,
  };
}
