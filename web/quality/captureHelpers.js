const OPTIONAL_SECTIONS = new Set(["sample", "dryMatter", "discard"]);

export function createEmptySample() {
  return {
    reference: "",
    sampledAt: "",
    sampledBy: "",
    provenance: "",
  };
}

export function createEmptyDryMatter(metadata) {
  return {
    ...metadata,
    value: "",
    unit: "%",
  };
}

export function createEmptyDiscard(metadata) {
  return {
    ...metadata,
    inspectedCount: "",
    discardedCount: "",
    unit: "frutos",
  };
}

/**
 * Establece o actualiza una sección opcional de calidad (sample, dryMatter, discard).
 */
export function setOptionalSection(capture, section, value) {
  if (!OPTIONAL_SECTIONS.has(section)) {
    throw new Error(`Sección opcional no reconocida: ${section}`);
  }
  return { ...capture, [section]: value };
}

/**
 * Retira explícitamente una sección opcional estableciéndola en null,
 * diferenciando valor ausente (null) de valor cero ("0" o 0) o válido.
 */
export function removeOptionalSection(capture, section) {
  return setOptionalSection(capture, section, null);
}

/**
 * Parsea entradas enteras de conteo preservando 0 como valor numérico explícito
 * y "" como campo vacío sin convertir "" en 0.
 */
export function parseCountInput(raw) {
  if (raw === "" || raw === null || raw === undefined) return "";
  const numeric = Number(raw);
  return Number.isNaN(numeric) ? "" : numeric;
}

/**
 * Normaliza la carga útil enviada a PUT /api/v1/quality/evaluations/:id
 * preservando null explícito para secciones opcionales ausentes/retiradas y
 * conservando valores cero válidos ("0" en dryMatter, 0 en discardedCount).
 */
export function normalizeCapturePayload(capture) {
  return {
    sample: capture.sample ?? null,
    weights: Array.isArray(capture.weights) ? capture.weights : [],
    dryMatter: capture.dryMatter ?? null,
    discard: capture.discard ?? null,
    temperatures: Array.isArray(capture.temperatures)
      ? capture.temperatures
      : [],
  };
}
