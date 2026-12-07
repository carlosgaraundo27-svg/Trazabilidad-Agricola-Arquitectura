/**
 * Gestiona Idempotency-Key por firma de comando en Acopio:
 * reutiliza la misma clave al reintentar el mismo comando tras un error,
 * genera una nueva si cambia la firma y se limpia explícitamente tras éxito.
 */
export function createIntentTracker(
  generateKey = () => globalThis.crypto.randomUUID(),
) {
  let state = null;
  return {
    getKey(signature) {
      if (!state || state.signature !== signature) {
        state = { signature, key: generateKey() };
      }
      return state.key;
    },
    reset() {
      state = null;
    },
    current() {
      return state ? { ...state } : null;
    },
  };
}

/**
 * Guardia secuencial contra respuestas asíncronas obsoletas (race conditions)
 * cuando el usuario cambia rápidamente de centro o dispara refrescos concurrentes.
 */
export function createLatestRequestGuard() {
  let sequence = 0;
  return {
    next() {
      sequence += 1;
      return sequence;
    },
    isLatest(token) {
      return token === sequence;
    },
    invalidate() {
      sequence += 1;
    },
  };
}
