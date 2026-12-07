/**
 * Gestión fail-safe del cierre de sesión local y remoto.
 * Garantiza que el estado autenticado local siempre se limpie incluso si el
 * servidor responde 401 (sesión expirada/revocada) o ocurre un fallo de red.
 */
export async function performLogout({ requestLogout, clearLocalSession }) {
  try {
    await requestLogout();
    return {
      ok: true,
      remoteRevoked: true,
      reason: "revoked",
      warning: "",
    };
  } catch (error) {
    if (error && error.status === 401) {
      return {
        ok: true,
        remoteRevoked: false,
        reason: "expired",
        warning: "",
      };
    }
    return {
      ok: true,
      remoteRevoked: false,
      reason: "network",
      warning:
        "Sesión cerrada en este navegador; no se pudo confirmar el cierre remoto.",
    };
  } finally {
    clearLocalSession();
  }
}
