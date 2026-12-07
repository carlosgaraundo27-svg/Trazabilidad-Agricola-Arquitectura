import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import {
  MAX_OBSERVATION_YEAR,
  MIN_OBSERVATION_YEAR,
  formatLimaLocalDateTime,
  parseDateTimeToIso,
  parseLimaDateTimeInput,
} from "../../web/measurements/dateValidation.js";
import {
  formatCenterName,
  formatParcelName,
  formatProducerName,
  formatRoleLabel,
  matchesSearch,
  shortCode,
} from "../../web/displayFormat.js";
import {
  buildDashboardBreakdowns,
  buildDashboardCards,
  computeBreakdownSegments,
  executeDashboardTasks,
  loadDashboardMetrics,
} from "../../web/components/dashboardMetrics.js";
import {
  createIntentTracker,
  createLatestRequestGuard,
} from "../../web/intake/intakeIntent.js";
import {
  createEmptyDiscard,
  createEmptyDryMatter,
  createEmptySample,
  normalizeCapturePayload,
  parseCountInput,
  removeOptionalSection,
  setOptionalSection,
} from "../../web/quality/captureHelpers.js";
import { api, listAll, setSession } from "../../web/api.js";
import { performLogout } from "../../web/sessionState.js";
import { computePublicationPagination } from "../../web/publication/publicationPagination.js";

describe("web/measurements/dateValidation", () => {
  it("formatea fechas ISO válidas en hora de Lima y devuelve vacío ante entradas inválidas o fuera de rango", () => {
    expect(formatLimaLocalDateTime("2026-12-06T15:30:45.123Z")).toBe(
      "2026-12-06T10:30:45.123",
    );
    expect(formatLimaLocalDateTime("")).toBe("");
    expect(formatLimaLocalDateTime(null)).toBe("");
    expect(formatLimaLocalDateTime(undefined)).toBe("");
    expect(formatLimaLocalDateTime(12345)).toBe("");
    expect(formatLimaLocalDateTime("no-es-fecha")).toBe("");
    expect(formatLimaLocalDateTime("1999-12-31T23:59:59.000Z")).toBe("");
    expect(formatLimaLocalDateTime("2101-01-01T00:00:00.000Z")).toBe("");
  });

  it("valida y convierte entradas datetime-local de Lima a ISO UTC sin lanzar RangeError", () => {
    expect(parseLimaDateTimeInput(null)).toEqual({
      ok: true,
      value: "",
      error: "",
    });
    expect(parseLimaDateTimeInput("   ")).toEqual({
      ok: true,
      value: "",
      error: "",
    });
    expect(parseLimaDateTimeInput(42).ok).toBe(false);
    expect(parseLimaDateTimeInput("2026/12/06").ok).toBe(false);

    const okSimple = parseLimaDateTimeInput("2026-12-06T10:30");
    expect(okSimple).toEqual({
      ok: true,
      value: "2026-12-06T15:30:00.000Z",
      error: "",
    });

    const okMillis = parseLimaDateTimeInput("2026-12-06T10:30:15.5");
    expect(okMillis).toEqual({
      ok: true,
      value: "2026-12-06T15:30:15.500Z",
      error: "",
    });

    expect(parseLimaDateTimeInput("1999-05-01T10:00").ok).toBe(false);
    expect(parseLimaDateTimeInput("2105-05-01T10:00").ok).toBe(false);
    expect(parseLimaDateTimeInput("2026-13-01T10:00").ok).toBe(false);
    expect(parseLimaDateTimeInput("2026-02-30T10:00").ok).toBe(false);
    expect(parseLimaDateTimeInput("2026-02-01T25:00").ok).toBe(false);
    expect(parseLimaDateTimeInput("2026-02-01T10:65").ok).toBe(false);
    expect(parseLimaDateTimeInput("2026-02-01T10:00:65").ok).toBe(false);
    expect(parseLimaDateTimeInput("2026-02-32T10:00").ok).toBe(false);

    const futureRejected = parseLimaDateTimeInput("2026-12-06T10:30", {
      allowFuture: false,
      now: Date.parse("2026-12-06T12:00:00.000Z"),
    });
    expect(futureRejected.ok).toBe(false);
    expect(futureRejected.error).toContain("posterior");

    expect(MIN_OBSERVATION_YEAR).toBe(2000);
    expect(MAX_OBSERVATION_YEAR).toBe(2100);
  });

  it("parseDateTimeToIso valida UTC, local, límites de año y fechas imposibles", () => {
    expect(parseDateTimeToIso("").ok).toBe(false);
    expect(parseDateTimeToIso(null).ok).toBe(false);
    expect(parseDateTimeToIso(999).ok).toBe(false);
    expect(parseDateTimeToIso("bad-format").ok).toBe(false);
    expect(parseDateTimeToIso("1998-01-01T00:00", { utc: true }).ok).toBe(
      false,
    );
    expect(parseDateTimeToIso("2026-04-31T10:00", { utc: true }).ok).toBe(
      false,
    );

    const utcRes = parseDateTimeToIso("2026-12-06T08:15:30.25", { utc: true });
    expect(utcRes).toEqual({
      ok: true,
      value: "2026-12-06T08:15:30.250Z",
      error: "",
    });

    const localRes = parseDateTimeToIso("2026-12-06T08:15", { utc: false });
    expect(localRes.ok).toBe(true);
    expect(localRes.value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/);
  });
});

describe("web/displayFormat", () => {
  it("formatea productores, parcelas, centros, roles, códigos cortos y búsqueda en tiempo lineal", () => {
    expect(formatProducerName("")).toBe("");
    expect(formatProducerName(null)).toBe("");
    expect(formatProducerName("Productora Ficticia Ana del Valle")).toBe(
      "Agrícola Valle Sagrado",
    );
    expect(formatProducerName("Productor ficticio Norte")).toBe(
      "Fundo San Antonio · Norte",
    );
    expect(formatProducerName("Productora ficticia")).toBe(
      "Agrícola Valle Sagrado",
    );
    expect(formatProducerName("Cooperativa Real Sur")).toBe(
      "Cooperativa Real Sur",
    );

    // Regresión S8786: entrada maliciosa con decenas de miles de espacios sin backtracking
    const t0 = performance.now();
    const evilProducer = `Productor ficticio${" ".repeat(40000)}X`;
    const evilParcel = `Parcela ficticia${" ".repeat(40000)}Y`;
    expect(formatProducerName(evilProducer)).toBe("Fundo San Antonio · X");
    expect(formatParcelName(evilParcel)).toBe(
      "Parcela Los Laureles - Sector Y",
    );
    expect(performance.now() - t0).toBeLessThan(200);

    expect(formatParcelName("")).toBe("");
    expect(formatParcelName("Parcela Demo Norte")).toBe(
      "Parcela Los Laureles - Sector A",
    );
    expect(formatParcelName("Parcela ficticia")).toBe(
      "Parcela Los Laureles - Sector A",
    );
    expect(formatParcelName("Parcela ficticia valle123")).toBe(
      "Parcela Los Laureles - Sector VALLE1",
    );
    expect(formatParcelName("Fundo Santa Elena")).toBe("Fundo Santa Elena");

    expect(formatCenterName("")).toBe("");
    expect(formatCenterName("Acopio Ficticio Norte")).toBe(
      "Centro de Acopio Norte",
    );
    expect(formatCenterName("Centro Real Ayacucho")).toBe(
      "Centro Real Ayacucho",
    );

    expect(formatRoleLabel("admin")).toBe("Administrador");
    expect(formatRoleLabel("collector")).toBe("Recolector de campo");
    expect(formatRoleLabel("viewer", [{ actions: ["quality:create"] }])).toBe(
      "Control de Calidad",
    );
    expect(formatRoleLabel("viewer", [{ actions: ["intake:receive"] }])).toBe(
      "Operador de Acopio",
    );
    expect(formatRoleLabel("viewer", [{ actions: ["inventory:admit"] }])).toBe(
      "Inventario y Logística",
    );
    expect(
      formatRoleLabel("viewer", [{ actions: ["publication:publish"] }]),
    ).toBe("Trazabilidad Pública");
    expect(formatRoleLabel("viewer", [])).toBe("Operador de centro");
    expect(formatRoleLabel("custom_role", [])).toBe("custom_role");
    expect(formatRoleLabel(undefined, [])).toBe("Usuario");

    expect(shortCode(null)).toBe("");
    expect(shortCode("SHORT-123")).toBe("SHORT-123");
    expect(shortCode("12345678-90ab-cdef-1234-567890abcdef")).toBe(
      "12345678…cdef",
    );

    expect(matchesSearch("   ", ["foo"])).toBe(true);
    expect(matchesSearch("norte", [null, undefined, "Acopio Norte"])).toBe(
      true,
    );
    expect(matchesSearch("sur", ["Acopio Norte"])).toBe(false);
  });
});

describe("web/components/dashboardMetrics", () => {
  it("ejecuta tareas del dashboard tolerando fallos parciales y acota segmentos <= 100%", async () => {
    const partial = await executeDashboardTasks([
      { label: "OK", run: async () => "ok" },
      {
        label: "FalloConMensaje",
        run: async () => Promise.reject(new Error("Timeout")),
      },
      { label: "FalloSinMensaje", run: async () => Promise.reject({}) },
    ]);
    expect(partial.succeededCount).toBe(1);
    expect(partial.failedSections).toEqual([
      { section: "FalloConMensaje", message: "Timeout" },
      { section: "FalloSinMensaje", message: "Error al consultar el módulo." },
    ]);
    expect(partial.errorMessage).toContain("Timeout");

    expect(computeBreakdownSegments([], 0)).toEqual([]);
    expect(
      computeBreakdownSegments(
        [
          { label: "A", value: -5 },
          { label: "B", value: Number.NaN },
        ],
        0,
      ),
    ).toEqual([
      { label: "A", value: 0, percent: 0 },
      { label: "B", value: 0, percent: 0 },
    ]);
    const segs = computeBreakdownSegments(
      [
        { label: "A", value: 80 },
        { label: "B", value: 40 },
        { label: "C", value: 0 },
      ],
      100,
    );
    const totalPct = segs.reduce((acc, s) => acc + s.percent, 0);
    expect(totalPct).toBeLessThanOrEqual(100);
    expect(segs[2].percent).toBe(0);
  });

  it("carga métricas completas de todos los módulos autorizados y construye tarjetas y distribuciones", async () => {
    const centers = [
      {
        id: "c-norte",
        name: "Acopio Ficticio Norte",
        actions: [
          "intake:read",
          "quality:read",
          "inventory:read",
          "shipment:read",
          "publication:read",
        ],
      },
    ];
    const fixtures = {
      "/producers": [{ id: "p1" }, { id: "p2" }],
      "/parcels": [{ id: "pa1" }],
      "/pre-lots": [{ id: "pl1" }, { id: "pl2" }, { id: "pl3" }],
      "/intake/receipts?centerId=c-norte": [
        { status: "confirmed" },
        { status: "weighed" },
        { status: "pending_review" },
      ],
      "/lots?centerId=c-norte": [{ id: "l1" }, { id: "l2" }],
      "/quality/lots?centerId=c-norte": [
        {
          evaluationState: "closed",
          qualityResult: "accepted",
          evaluationId: "e1",
        },
        {
          evaluationState: "closed",
          qualityResult: "observed",
          evaluationId: "e2",
        },
        {
          evaluationState: "closed",
          qualityResult: "rejected",
          evaluationId: "e3",
        },
        { evaluationState: "draft", evaluationId: "e4" },
        { evaluationId: null },
      ],
      "/inventory?centerId=c-norte": [
        { disposition: "released" },
        { disposition: "quarantine" },
      ],
      "/shipments?centerId=c-norte": [
        { state: "draft" },
        { state: "reserved" },
        { state: "in_transit" },
        { state: "delivered" },
        { state: "cancelled" },
      ],
      "/publications/lots?centerId=c-norte": [
        { state: "published" },
        { state: "unpublished" },
        { state: "withdrawn" },
      ],
    };

    const { data, errorMessage } = await loadDashboardMetrics({
      user: { id: "u1", role: "collector" },
      centers,
      fetchList: async (path) => fixtures[path] ?? [],
    });

    expect(errorMessage).toBe("");
    expect(data.producers).toBe(2);
    expect(data.parcels).toBe(1);
    expect(data.preLots).toBe(3);
    expect(data.receipts).toBe(3);
    expect(data.lots).toBe(2);
    expect(data.qualityLots).toBe(5);
    expect(data.inventoryEntries).toBe(2);
    expect(data.shipments).toBe(5);
    expect(data.publications).toBe(1);

    const cards = buildDashboardCards(data);
    expect(cards.map((c) => c.key)).toEqual([
      "producers",
      "parcels",
      "preLots",
      "receipts",
      "lots",
      "quality",
      "inventory",
      "shipments",
      "publications",
    ]);
    expect(cards.find((c) => c.key === "receipts").detail).toContain(
      "1 pendiente(s)",
    );

    const cardsConfirmedOnly = buildDashboardCards({
      receipts: 2,
      receiptBreakdown: { confirmed: 2, weighed: 0, pending_review: 0 },
    });
    expect(cardsConfirmedOnly[0].detail).toContain("2 confirmada(s)");
    expect(buildDashboardCards(null)).toEqual([]);

    const breakdowns = buildDashboardBreakdowns(data);
    expect(breakdowns).toHaveLength(4);
    expect(buildDashboardBreakdowns(null)).toEqual([]);

    const failedAll = await loadDashboardMetrics({
      user: { id: "u2", role: "admin" },
      centers: [],
      fetchList: async () => {
        throw new Error("DB caída");
      },
    });
    expect(failedAll.data).toBeNull();
    expect(failedAll.errorMessage).toContain("DB caída");

    const emptyRole = await loadDashboardMetrics({
      user: { id: "u3", role: "viewer" },
      centers: [],
      fetchList: async () => [],
    });
    expect(emptyRole.data).not.toBeNull();
    expect(emptyRole.errorMessage).toBe("");
  });
});

describe("web/intake/intakeIntent y web/quality/captureHelpers", () => {
  it("mantiene Idempotency-Key por firma y descarta respuestas fuera de secuencia", () => {
    let seq = 0;
    const tracker = createIntentTracker(() => `key-${++seq}`);
    expect(tracker.current()).toBeNull();
    const k1 = tracker.getKey("receive:1");
    expect(tracker.getKey("receive:1")).toBe(k1);
    expect(tracker.current()).toEqual({ signature: "receive:1", key: "key-1" });
    const k2 = tracker.getKey("receive:2");
    expect(k2).toBe("key-2");
    tracker.reset();
    expect(tracker.current()).toBeNull();

    const defaultTracker = createIntentTracker();
    expect(defaultTracker.getKey("a")).toMatch(/^[a-f0-9-]{36}$/i);

    const guard = createLatestRequestGuard();
    const t1 = guard.next();
    expect(guard.isLatest(t1)).toBe(true);
    const t2 = guard.next();
    expect(guard.isLatest(t1)).toBe(false);
    expect(guard.isLatest(t2)).toBe(true);
    guard.invalidate();
    expect(guard.isLatest(t2)).toBe(false);
  });

  it("construye, actualiza, retira a null y normaliza secciones opcionales de Calidad", () => {
    const meta = { measuredAt: "", observedBy: "", provenance: "", method: "" };
    expect(createEmptySample()).toEqual({
      reference: "",
      sampledAt: "",
      sampledBy: "",
      provenance: "",
    });
    expect(createEmptyDryMatter(meta)).toEqual({
      ...meta,
      value: "",
      unit: "%",
    });
    expect(createEmptyDiscard(meta)).toEqual({
      ...meta,
      inspectedCount: "",
      discardedCount: "",
      unit: "frutos",
    });

    const base = {
      sample: createEmptySample(),
      dryMatter: { value: "0" },
      discard: { discardedCount: 0 },
    };
    expect(
      setOptionalSection(base, "dryMatter", { value: "23.5" }).dryMatter.value,
    ).toBe("23.5");
    expect(removeOptionalSection(base, "sample").sample).toBeNull();
    expect(() => setOptionalSection(base, "invalida", {})).toThrow(
      "Sección opcional no reconocida",
    );

    expect(parseCountInput("")).toBe("");
    expect(parseCountInput(null)).toBe("");
    expect(parseCountInput(undefined)).toBe("");
    expect(parseCountInput("abc")).toBe("");
    expect(parseCountInput("0")).toBe(0);
    expect(parseCountInput("15")).toBe(15);

    expect(normalizeCapturePayload({})).toEqual({
      sample: null,
      weights: [],
      dryMatter: null,
      discard: null,
      temperatures: [],
    });
    expect(
      normalizeCapturePayload({
        sample: { reference: "M-1" },
        weights: [{ netKg: "10" }],
        dryMatter: { value: "0" },
        discard: { discardedCount: 0 },
        temperatures: [{ value: "4.2" }],
      }),
    ).toEqual({
      sample: { reference: "M-1" },
      weights: [{ netKg: "10" }],
      dryMatter: { value: "0" },
      discard: { discardedCount: 0 },
      temperatures: [{ value: "4.2" }],
    });
  });
});

describe("web/api, web/sessionState y web/publication/publicationPagination", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setSession(null);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setSession(null);
  });

  it("envía headers CSRF/Idempotency, maneja 204, errores JSON y texto plano, y pagina listAll", async () => {
    setSession({ csrfToken: "csrf-123" });
    globalThis.fetch = jest.fn(async (url, opts) => {
      if (url === "/api/v1/empty") {
        return { status: 204, ok: true, text: async () => "" };
      }
      if (url === "/api/v1/fail-json") {
        return {
          status: 422,
          ok: false,
          text: async () =>
            JSON.stringify({
              error: { code: "BAD_INPUT", message: "Dato inválido" },
            }),
        };
      }
      if (url === "/api/v1/fail-text") {
        return { status: 502, ok: false, text: async () => "Bad Gateway" };
      }
      if (url === "/api/v1/items?centerId=c1&offset=0") {
        return {
          status: 200,
          ok: true,
          text: async () =>
            JSON.stringify({ items: [{ id: 1 }, { id: 2 }], limit: 2 }),
        };
      }
      if (url === "/api/v1/items?centerId=c1&offset=2") {
        return {
          status: 200,
          ok: true,
          text: async () => JSON.stringify({ items: [{ id: 3 }], limit: 2 }),
        };
      }
      if (url === "/api/v1/plain?offset=0") {
        return {
          status: 200,
          ok: true,
          text: async () => JSON.stringify({ items: [], limit: 100 }),
        };
      }
      return {
        status: 200,
        ok: true,
        text: async () =>
          JSON.stringify({ url, headers: opts.headers, body: opts.body }),
      };
    });

    expect(await api("/empty", { method: "DELETE" })).toBeNull();

    const post = await api("/submit", {
      method: "POST",
      body: { a: 1 },
      key: "idem-1",
    });
    expect(post.headers["X-CSRF-Token"]).toBe("csrf-123");
    expect(post.headers["Idempotency-Key"]).toBe("idem-1");
    expect(post.body).toBe('{"a":1}');

    await expect(api("/fail-json")).rejects.toMatchObject({
      message: "Dato inválido",
      status: 422,
      code: "BAD_INPUT",
    });
    await expect(api("/fail-text")).rejects.toMatchObject({
      message: "No se pudo completar la solicitud.",
      status: 502,
    });

    expect(await listAll("/items?centerId=c1")).toEqual([
      { id: 1 },
      { id: 2 },
      { id: 3 },
    ]);
    expect(await listAll("/plain")).toEqual([]);
  });

  it("performLogout limpia sesión local en 200, 401 y fallo de red", async () => {
    let cleared = 0;
    const ok = await performLogout({
      requestLogout: async () => {},
      clearLocalSession: () => {
        cleared += 1;
      },
    });
    expect(ok).toEqual({
      ok: true,
      remoteRevoked: true,
      reason: "revoked",
      warning: "",
    });

    const expired = await performLogout({
      requestLogout: async () => {
        const err = new Error("Expired");
        err.status = 401;
        throw err;
      },
      clearLocalSession: () => {
        cleared += 1;
      },
    });
    expect(expired.reason).toBe("expired");
    expect(expired.warning).toBe("");

    const net = await performLogout({
      requestLogout: async () => {
        throw new Error("Offline");
      },
      clearLocalSession: () => {
        cleared += 1;
      },
    });
    expect(net.reason).toBe("network");
    expect(net.warning).toContain("no se pudo confirmar");
    expect(cleared).toBe(3);
  });

  it("computePublicationPagination bloquea navegación cuando hay trabajo pendiente o en vuelo", () => {
    expect(computePublicationPagination({ offset: 0, itemCount: 100 })).toEqual(
      {
        page: 1,
        blocked: false,
        canPrev: false,
        canNext: true,
        prevOffset: 0,
        nextOffset: 100,
      },
    );
    expect(
      computePublicationPagination({
        offset: 100,
        itemCount: 40,
        busy: true,
      }),
    ).toEqual({
      page: 2,
      blocked: true,
      canPrev: false,
      canNext: false,
      prevOffset: 0,
      nextOffset: 200,
    });
    expect(
      computePublicationPagination({ offset: Number.NaN, pending: { id: 1 } }),
    ).toMatchObject({ page: 1, blocked: true, canPrev: false, canNext: false });
  });
});
