/**
 * Ejecuta en paralelo un conjunto de tareas nombradas del Dashboard usando
 * Promise.allSettled para tolerar fallos parciales sin ocultar errores ni
 * fabricar datos falsos en las secciones que fallaron.
 */
export async function executeDashboardTasks(namedTasks) {
  const settled = await Promise.allSettled(
    namedTasks.map((task) => task.run()),
  );
  const failedSections = [];
  let succeededCount = 0;

  settled.forEach((outcome, index) => {
    if (outcome.status === "fulfilled") {
      succeededCount += 1;
      return;
    }
    const reason = outcome.reason;
    const message =
      reason && typeof reason.message === "string" && reason.message.trim()
        ? reason.message.trim()
        : "Error al consultar el módulo.";
    failedSections.push({
      section: namedTasks[index].label,
      message,
    });
  });

  const errorMessage = failedSections.length
    ? `No se pudieron cargar algunos indicadores (${failedSections.map((f) => `${f.section}: ${f.message}`).join("; ")}).`
    : "";

  return {
    succeededCount,
    failedSections,
    errorMessage,
  };
}

/**
 * Calcula porcentajes seguros [0, 100] para barras apiladas evitando que
 * segmentos individuales o la suma total superen 100%.
 */
export function computeBreakdownSegments(items, total) {
  const sanitized = (items ?? []).map((item) => ({
    ...item,
    value:
      typeof item.value === "number" &&
      Number.isFinite(item.value) &&
      item.value > 0
        ? item.value
        : 0,
  }));
  const sum = sanitized.reduce((acc, item) => acc + item.value, 0);
  const baseTotal =
    typeof total === "number" && Number.isFinite(total) && total > 0
      ? Math.max(total, sum)
      : sum;

  if (baseTotal <= 0) {
    return sanitized.map((item) => ({ ...item, percent: 0 }));
  }

  let remaining = 100;
  return sanitized.map((item) => {
    if (item.value <= 0 || remaining <= 0) {
      return { ...item, percent: 0 };
    }
    const raw = (item.value / baseTotal) * 100;
    const clamped = Math.min(remaining, Math.max(0, Math.min(100, raw)));
    remaining = Math.max(0, remaining - clamped);
    return {
      ...item,
      percent: Number(clamped.toFixed(2)),
    };
  });
}
