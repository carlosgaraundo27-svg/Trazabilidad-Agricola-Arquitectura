import test from "node:test";
import assert from "node:assert/strict";
import { performLogout } from "../../web/sessionState.js";
import {
  formatLimaLocalDateTime,
  parseDateTimeToIso,
  parseLimaDateTimeInput,
} from "../../web/measurements/dateValidation.js";
import {
  createEmptyDiscard,
  createEmptyDryMatter,
  createEmptySample,
  normalizeCapturePayload,
  parseCountInput,
  removeOptionalSection,
  setOptionalSection,
} from "../../web/quality/captureHelpers.js";
import {
  computeBreakdownSegments,
  executeDashboardTasks,
} from "../../web/components/dashboardMetrics.js";
import {
  createIntentTracker,
  createLatestRequestGuard,
} from "../../web/intake/intakeIntent.js";
import { computePublicationPagination } from "../../web/publication/publicationPagination.js";
import { formatCenterName, matchesSearch } from "../../web/displayFormat.js";
import {
  emptyCapture,
  updateQualityInput,
} from "../../server/modules/intake/quality-domain.js";

test("H-01: logout con 200 limpia sesión local y confirma revocación remota", async () => {
  let local = { user: { id: "u-1" }, csrfToken: "tok-secreto", centers: [1] };
  const outcome = await performLogout({
    requestLogout: async () => null,
    clearLocalSession: () => {
      local = null;
    },
  });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.remoteRevoked, true);
  assert.equal(outcome.warning, "");
  assert.equal(local, null);
});

test("H-01: logout con 401 (sesión expirada) cierra sesión local sin bloquear ni emitir alerta", async () => {
  let local = { user: { id: "u-2" }, csrfToken: "tok-expirado" };
  let cleared = 0;
  const outcome = await performLogout({
    requestLogout: async () => {
      const err = new Error("Sesión no válida");
      err.status = 401;
      throw err;
    },
    clearLocalSession: () => {
      cleared += 1;
      local = null;
    },
  });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.remoteRevoked, false);
  assert.equal(outcome.reason, "expired");
  assert.equal(outcome.warning, "");
  assert.equal(cleared, 1);
  assert.equal(local, null);
});

test("H-01: logout con fallo de red limpia sesión local sin exponer credenciales", async () => {
  let local = { user: { id: "u-3" }, csrfToken: "super-secret-token" };
  const outcome = await performLogout({
    requestLogout: async () => {
      throw new TypeError("Failed to fetch super-secret-token");
    },
    clearLocalSession: () => {
      local = null;
    },
  });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.remoteRevoked, false);
  assert.equal(outcome.reason, "network");
  assert.ok(outcome.warning.length > 0);
  assert.equal(outcome.warning.includes("super-secret-token"), false);
  assert.equal(local, null);
});

test("H-02: validación y formateo de fechas Lima maneja válidas, vacías, inválidas, fuera de rango y nulas sin RangeError", () => {
  const valid = parseLimaDateTimeInput("2026-06-15T10:30:45.125");
  assert.equal(valid.ok, true);
  assert.equal(valid.value, "2026-06-15T15:30:45.125Z");
  assert.equal(
    formatLimaLocalDateTime("2026-06-15T15:30:45.125Z"),
    "2026-06-15T10:30:45.125",
  );

  // Vacío, null, undefined
  for (const empty of ["", "   ", null, undefined]) {
    const res = parseLimaDateTimeInput(empty);
    assert.equal(res.ok, true);
    assert.equal(res.value, "");
    assert.equal(res.error, "");
    assert.equal(formatLimaLocalDateTime(empty), "");
  }

  // Fechas inválidas (calendario inexistente y formato malformado)
  for (const invalid of [
    "2026-02-30T10:00",
    "2026-13-01T10:00",
    "2026-06-15T25:00",
    "fecha-invalida",
    12345,
  ]) {
    const res = parseLimaDateTimeInput(invalid);
    assert.equal(res.ok, false);
    assert.equal(res.value, "");
    assert.ok(res.error.length > 0);
  }
  assert.equal(formatLimaLocalDateTime("not-a-date"), "");

  // Fechas fuera del rango permitido (2000-2100)
  for (const outOfRange of ["1999-12-31T23:59", "2101-01-01T00:00"]) {
    const res = parseLimaDateTimeInput(outOfRange);
    assert.equal(res.ok, false);
    assert.match(res.error, /2000-2100/);
  }
  assert.equal(formatLimaLocalDateTime("1800-01-01T00:00:00.000Z"), "");
  assert.equal(formatLimaLocalDateTime("2250-01-01T00:00:00.000Z"), "");

  // parseDateTimeToIso (UTC para reportes)
  const utcOk = parseDateTimeToIso("2026-01-03T00:00:00.000", { utc: true });
  assert.equal(utcOk.ok, true);
  assert.equal(utcOk.value, "2026-01-03T00:00:00.000Z");
  assert.equal(
    parseDateTimeToIso("2026-02-30T00:00:00.000", { utc: true }).ok,
    false,
  );
  assert.equal(parseDateTimeToIso("", { utc: true }).ok, false);
});

test("H-03: Calidad permite agregar, modificar, retirar (null) y volver a registrar sample, dryMatter y discard diferenciando 0 de ausente", () => {
  const meta = {
    measuredAt: "2026-06-15T15:30:00.000Z",
    observedBy: "Inspector QA",
    provenance: "Registro laboratorio",
    method: "Estufa 105C",
  };
  let capture = emptyCapture();

  // 1. Agregar las 3 secciones opcionales incluyendo valores cero válidos
  capture = setOptionalSection(capture, "sample", {
    ...createEmptySample(),
    reference: "M-001",
    sampledAt: "2026-06-15T15:00:00.000Z",
    sampledBy: "Inspector QA",
    provenance: "Muestreo de lote",
  });
  capture = setOptionalSection(capture, "dryMatter", {
    ...createEmptyDryMatter(meta),
    value: "0",
  });
  capture = setOptionalSection(capture, "discard", {
    ...createEmptyDiscard(meta),
    inspectedCount: parseCountInput("20"),
    discardedCount: parseCountInput("0"),
  });

  // Diferenciar explícitamente "" vs 0
  assert.equal(parseCountInput(""), "");
  assert.equal(parseCountInput("0"), 0);
  assert.equal(capture.dryMatter.value, "0");
  assert.equal(capture.discard.discardedCount, 0);

  // Validar carga útil con valores cero contra el contrato real de backend
  const withZeroPayload = {
    expectedVersion: 1,
    ...normalizeCapturePayload(capture),
  };
  assert.doesNotThrow(() => updateQualityInput.parse(withZeroPayload));

  // 2. Modificar dryMatter y discard
  capture = setOptionalSection(capture, "dryMatter", {
    ...capture.dryMatter,
    value: "24.5",
  });
  capture = setOptionalSection(capture, "discard", {
    ...capture.discard,
    discardedCount: parseCountInput("2"),
  });
  assert.equal(capture.dryMatter.value, "24.5");
  assert.equal(capture.discard.discardedCount, 2);

  // 3. Retirar las 3 secciones -> payload conserva null explícito y pasa contrato backend
  capture = removeOptionalSection(capture, "sample");
  capture = removeOptionalSection(capture, "dryMatter");
  capture = removeOptionalSection(capture, "discard");
  const removedPayload = normalizeCapturePayload(capture);
  assert.equal(removedPayload.sample, null);
  assert.equal(removedPayload.dryMatter, null);
  assert.equal(removedPayload.discard, null);
  assert.doesNotThrow(() =>
    updateQualityInput.parse({ expectedVersion: 2, ...removedPayload }),
  );

  // 4. Volver a registrar tras retirar
  capture = setOptionalSection(capture, "sample", {
    ...createEmptySample(),
    reference: "M-002",
    sampledAt: "2026-06-15T16:00:00.000Z",
    sampledBy: "Inspector QA",
    provenance: "Nuevo muestreo",
  });
  assert.equal(capture.sample.reference, "M-002");
});

test("M-01: Dashboard acota porcentajes <= 100% y tolera fallos parciales con Promise.allSettled sin ocultar errores", async () => {
  const segs = computeBreakdownSegments(
    [
      { label: "A", value: 80 },
      { label: "B", value: 60 },
      { label: "C", value: -5 },
    ],
    100,
  );
  const sumPct = segs.reduce((acc, s) => acc + s.percent, 0);
  assert.ok(sumPct <= 100);
  assert.ok(segs.every((s) => s.percent >= 0 && s.percent <= 100));
  assert.equal(segs[2].percent, 0);

  const zeroSegs = computeBreakdownSegments([{ label: "X", value: 0 }], 0);
  assert.equal(zeroSegs[0].percent, 0);

  const result = { okSection: null, failedSection: null };
  const summary = await executeDashboardTasks([
    {
      label: "Lotes",
      run: async () => {
        result.okSection = 12;
      },
    },
    {
      label: "Calidad",
      run: async () => {
        throw new Error("Servicio no disponible");
      },
    },
  ]);
  assert.equal(result.okSection, 12);
  assert.equal(result.failedSection, null);
  assert.equal(summary.succeededCount, 1);
  assert.equal(summary.failedSections.length, 1);
  assert.match(summary.errorMessage, /Calidad/);
});

test("M-03 y M-05: filtrado de productores sin límite de 8 y formatCenterName preserva nombres reales", () => {
  const producers = Array.from({ length: 15 }, (_, i) => ({
    id: `p-${i + 1}`,
    name: `Fundo Productor ${i + 1}`,
  }));
  const matched = producers.filter((p) =>
    matchesSearch("Productor 14", [p.name]),
  );
  assert.equal(producers.length, 15);
  assert.equal(matched.length, 1);
  assert.equal(matched[0].id, "p-14");

  assert.equal(
    formatCenterName("Acopio Ficticio Norte"),
    "Centro de Acopio Norte",
  );
  assert.equal(
    formatCenterName("  Planta Empacadora Chincha  "),
    "Planta Empacadora Chincha",
  );
  assert.equal(formatCenterName(null), "");
  assert.equal(formatCenterName(""), "");
});

test("M-04: Acopio reutiliza Idempotency-Key en reintento, limpia tras éxito y descarta respuestas obsoletas", () => {
  let seqId = 0;
  const tracker = createIntentTracker(() => `key-${++seqId}`);
  const k1 = tracker.getKey('{"path":"/intake/receipts","body":{"a":1}}');
  const k1Retry = tracker.getKey('{"path":"/intake/receipts","body":{"a":1}}');
  assert.equal(k1, k1Retry);
  const k2 = tracker.getKey('{"path":"/intake/receipts","body":{"a":2}}');
  assert.notEqual(k1, k2);
  tracker.reset();
  assert.equal(tracker.current(), null);
  const k3 = tracker.getKey('{"path":"/intake/receipts","body":{"a":2}}');
  assert.notEqual(k2, k3);

  const guard = createLatestRequestGuard();
  const centerASeq = guard.next();
  const centerBSeq = guard.next();
  assert.equal(guard.isLatest(centerASeq), false);
  assert.equal(guard.isLatest(centerBSeq), true);
  guard.invalidate();
  assert.equal(guard.isLatest(centerBSeq), false);
});

test("M-06: paginación de Publicación bloquea navegación con pending/busy/loading y calcula páginas válidas", () => {
  const withPending = computePublicationPagination({
    offset: 100,
    itemCount: 100,
    busy: false,
    loading: false,
    pending: { path: "/publications/lots/1", key: "k" },
  });
  assert.equal(withPending.blocked, true);
  assert.equal(withPending.canPrev, false);
  assert.equal(withPending.canNext, false);

  const readyMiddle = computePublicationPagination({
    offset: 100,
    itemCount: 100,
    busy: false,
    loading: false,
    pending: null,
  });
  assert.equal(readyMiddle.page, 2);
  assert.equal(readyMiddle.canPrev, true);
  assert.equal(readyMiddle.canNext, true);
  assert.equal(readyMiddle.prevOffset, 0);
  assert.equal(readyMiddle.nextOffset, 200);

  const lastPage = computePublicationPagination({
    offset: 200,
    itemCount: 42,
    busy: false,
    loading: false,
    pending: null,
  });
  assert.equal(lastPage.page, 3);
  assert.equal(lastPage.canPrev, true);
  assert.equal(lastPage.canNext, false);
});
