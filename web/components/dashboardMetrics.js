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

function createEmptyMetrics() {
  return {
    producers: null,
    parcels: null,
    preLots: null,
    receipts: null,
    receiptBreakdown: null,
    lots: null,
    qualityLots: null,
    qualityBreakdown: null,
    inventoryEntries: null,
    inventoryBreakdown: null,
    shipments: null,
    shipmentBreakdown: null,
    publications: null,
    publicationBreakdown: null,
  };
}

async function fetchCentersList(centers, basePath, fetchList) {
  const lists = await Promise.all(
    centers.map((c) =>
      fetchList(`${basePath}?centerId=${encodeURIComponent(c.id)}`),
    ),
  );
  return lists.flat();
}

function summarizeReceipts(items) {
  return {
    confirmed: items.filter((r) => r.status === "confirmed").length,
    weighed: items.filter((r) => r.status === "weighed").length,
    pending_review: items.filter((r) => r.status === "pending_review").length,
  };
}

function summarizeQuality(items) {
  return {
    accepted: items.filter(
      (l) => l.evaluationState === "closed" && l.qualityResult === "accepted",
    ).length,
    observed: items.filter(
      (l) => l.evaluationState === "closed" && l.qualityResult === "observed",
    ).length,
    rejected: items.filter(
      (l) => l.evaluationState === "closed" && l.qualityResult === "rejected",
    ).length,
    draft: items.filter((l) => l.evaluationState === "draft").length,
    pending: items.filter((l) => !l.evaluationId).length,
  };
}

function summarizeInventory(items) {
  return {
    released: items.filter((e) => e.disposition === "released").length,
    quarantine: items.filter((e) => e.disposition === "quarantine").length,
  };
}

function summarizeShipments(items) {
  return {
    draft: items.filter((s) => s.state === "draft").length,
    reserved: items.filter((s) => s.state === "reserved").length,
    in_transit: items.filter((s) => s.state === "in_transit").length,
    delivered: items.filter((s) => s.state === "delivered").length,
    cancelled: items.filter((s) => s.state === "cancelled").length,
  };
}

function summarizePublications(items) {
  return {
    published: items.filter((l) => l.state === "published").length,
    unpublished: items.filter((l) => l.state === "unpublished").length,
    withdrawn: items.filter((l) => l.state === "withdrawn").length,
  };
}

function buildDashboardTasks(user, centers, result, fetchList) {
  const tasks = [];
  if (user.role === "admin" || user.role === "collector") {
    tasks.push(
      {
        label: "Productores",
        run: async () => {
          result.producers = (await fetchList("/producers")).length;
        },
      },
      {
        label: "Parcelas",
        run: async () => {
          result.parcels = (await fetchList("/parcels")).length;
        },
      },
    );
  }
  if (user.role === "collector") {
    tasks.push({
      label: "Pre-lotes",
      run: async () => {
        result.preLots = (await fetchList("/pre-lots")).length;
      },
    });
  }

  const byAction = (action) =>
    centers.filter((c) => c.actions?.includes(action));

  const intakeCenters = byAction("intake:read");
  if (intakeCenters.length) {
    tasks.push(
      {
        label: "Recepciones",
        run: async () => {
          const all = await fetchCentersList(
            intakeCenters,
            "/intake/receipts",
            fetchList,
          );
          result.receipts = all.length;
          result.receiptBreakdown = summarizeReceipts(all);
        },
      },
      {
        label: "Lotes",
        run: async () => {
          const all = await fetchCentersList(intakeCenters, "/lots", fetchList);
          result.lots = all.length;
        },
      },
    );
  }

  const qualityCenters = byAction("quality:read");
  if (qualityCenters.length) {
    tasks.push({
      label: "Calidad",
      run: async () => {
        const all = await fetchCentersList(
          qualityCenters,
          "/quality/lots",
          fetchList,
        );
        result.qualityLots = all.length;
        result.qualityBreakdown = summarizeQuality(all);
      },
    });
  }

  const inventoryCenters = byAction("inventory:read");
  if (inventoryCenters.length) {
    tasks.push({
      label: "Inventario",
      run: async () => {
        const all = await fetchCentersList(
          inventoryCenters,
          "/inventory",
          fetchList,
        );
        result.inventoryEntries = all.length;
        result.inventoryBreakdown = summarizeInventory(all);
      },
    });
  }

  const shipmentCenters = byAction("shipment:read");
  if (shipmentCenters.length) {
    tasks.push({
      label: "Despachos",
      run: async () => {
        const all = await fetchCentersList(
          shipmentCenters,
          "/shipments",
          fetchList,
        );
        result.shipments = all.length;
        result.shipmentBreakdown = summarizeShipments(all);
      },
    });
  }

  const pubCenters = byAction("publication:read");
  if (pubCenters.length) {
    tasks.push({
      label: "Publicación QR",
      run: async () => {
        const all = await fetchCentersList(
          pubCenters,
          "/publications/lots",
          fetchList,
        );
        const breakdown = summarizePublications(all);
        result.publications = breakdown.published;
        result.publicationBreakdown = breakdown;
      },
    });
  }

  return tasks;
}

/**
 * Carga las métricas autorizadas del Dashboard tolerando fallos parciales.
 */
export async function loadDashboardMetrics({ user, centers = [], fetchList }) {
  const result = createEmptyMetrics();
  const tasks = buildDashboardTasks(user, centers, result, fetchList);
  const summary = await executeDashboardTasks(tasks);
  return {
    data: tasks.length === 0 || summary.succeededCount > 0 ? result : null,
    errorMessage: summary.errorMessage,
  };
}

/**
 * Construye las tarjetas KPI visibles a partir de métricas cargadas.
 */
export function buildDashboardCards(metrics) {
  if (!metrics) return [];
  const cards = [];
  if (metrics.producers !== null && metrics.producers !== undefined) {
    cards.push({
      key: "producers",
      label: "Productores registrados",
      value: metrics.producers,
      icon: "user",
      tone: "forest",
      target: "origin",
      detail: "Origen autorizado",
    });
  }
  if (metrics.parcels !== null && metrics.parcels !== undefined) {
    cards.push({
      key: "parcels",
      label: "Parcelas registradas",
      value: metrics.parcels,
      icon: "map",
      tone: "emerald",
      target: "origin",
      detail: "Georreferenciadas",
    });
  }
  if (metrics.preLots !== null && metrics.preLots !== undefined) {
    cards.push({
      key: "preLots",
      label: "Pre-lotes registrados",
      value: metrics.preLots,
      icon: "sprout",
      tone: "medium",
      target: "origin",
      detail: "Cosecha de tus parcelas",
    });
  }
  if (metrics.receipts !== null && metrics.receipts !== undefined) {
    cards.push({
      key: "receipts",
      label: "Recepciones en acopio",
      value: metrics.receipts,
      icon: "box",
      tone: "forest",
      target: "intake",
      detail:
        metrics.receiptBreakdown?.pending_review > 0
          ? `${metrics.receiptBreakdown.pending_review} pendiente(s) de revisión`
          : `${metrics.receiptBreakdown?.confirmed ?? 0} confirmada(s)`,
    });
  }
  if (metrics.lots !== null && metrics.lots !== undefined) {
    cards.push({
      key: "lots",
      label: "Lotes consolidados",
      value: metrics.lots,
      icon: "box",
      tone: "emerald",
      target: "intake",
      detail: "Trazabilidad de origen conservada",
    });
  }
  if (metrics.qualityLots !== null && metrics.qualityLots !== undefined) {
    const inEval =
      (metrics.qualityBreakdown?.draft ?? 0) +
      (metrics.qualityBreakdown?.pending ?? 0);
    cards.push({
      key: "quality",
      label: "Lotes en evaluación de calidad",
      value: inEval,
      icon: "clipboard",
      tone: "medium",
      target: "quality",
      detail: `De ${metrics.qualityLots} lote(s) en centro (${metrics.qualityBreakdown?.accepted ?? 0} aprobado(s))`,
    });
  }
  if (
    metrics.inventoryEntries !== null &&
    metrics.inventoryEntries !== undefined
  ) {
    cards.push({
      key: "inventory",
      label: "Existencias en inventario",
      value: metrics.inventoryEntries,
      icon: "truck",
      tone: "forest",
      target: "logistics",
      detail: `${metrics.inventoryBreakdown?.released ?? 0} liberado(s) · ${metrics.inventoryBreakdown?.quarantine ?? 0} en cuarentena`,
    });
  }
  if (metrics.shipments !== null && metrics.shipments !== undefined) {
    cards.push({
      key: "shipments",
      label: "Despachos registrados",
      value: metrics.shipments,
      icon: "truck",
      tone: "emerald",
      target: "logistics",
      detail: `${metrics.shipmentBreakdown?.in_transit ?? 0} en tránsito · ${metrics.shipmentBreakdown?.delivered ?? 0} entregado(s)`,
    });
  }
  if (metrics.publications !== null && metrics.publications !== undefined) {
    cards.push({
      key: "publications",
      label: "Lotes publicados con QR",
      value: metrics.publications,
      icon: "qr",
      tone: "medium",
      target: "publication",
      detail: `${metrics.publicationBreakdown?.withdrawn ?? 0} retirado(s) · ${metrics.publicationBreakdown?.unpublished ?? 0} sin publicar`,
    });
  }
  return cards;
}

/**
 * Construye los bloques de distribución porcentual visibles en el Dashboard.
 */
export function buildDashboardBreakdowns(metrics) {
  if (!metrics) return [];
  const breakdowns = [];
  if (metrics.receiptBreakdown && metrics.receipts > 0) {
    breakdowns.push({
      title: "Estado de recepciones en acopio",
      total: metrics.receipts,
      items: [
        {
          label: "Confirmadas",
          value: metrics.receiptBreakdown.confirmed,
          tone: "success",
        },
        {
          label: "Pesadas",
          value: metrics.receiptBreakdown.weighed,
          tone: "info",
        },
        {
          label: "Pendiente de revisión",
          value: metrics.receiptBreakdown.pending_review,
          tone: "warning",
        },
      ],
    });
  }
  if (metrics.qualityBreakdown && metrics.qualityLots > 0) {
    breakdowns.push({
      title: "Distribución de evaluaciones de calidad",
      total: metrics.qualityLots,
      items: [
        {
          label: "Aprobados",
          value: metrics.qualityBreakdown.accepted,
          tone: "success",
        },
        {
          label: "Observados",
          value: metrics.qualityBreakdown.observed,
          tone: "warning",
        },
        {
          label: "Rechazados",
          value: metrics.qualityBreakdown.rejected,
          tone: "danger",
        },
        {
          label: "Borrador",
          value: metrics.qualityBreakdown.draft,
          tone: "info",
        },
        {
          label: "Sin evaluación",
          value: metrics.qualityBreakdown.pending,
          tone: "neutral",
        },
      ],
    });
  }
  if (metrics.shipmentBreakdown && metrics.shipments > 0) {
    breakdowns.push({
      title: "Estado de despachos logísticos",
      total: metrics.shipments,
      items: [
        {
          label: "Entregados",
          value: metrics.shipmentBreakdown.delivered,
          tone: "success",
        },
        {
          label: "En tránsito",
          value: metrics.shipmentBreakdown.in_transit,
          tone: "info",
        },
        {
          label: "Reservados",
          value: metrics.shipmentBreakdown.reserved,
          tone: "warning",
        },
        {
          label: "En preparación",
          value: metrics.shipmentBreakdown.draft,
          tone: "neutral",
        },
        {
          label: "Cancelados",
          value: metrics.shipmentBreakdown.cancelled,
          tone: "danger",
        },
      ],
    });
  }
  if (metrics.publicationBreakdown) {
    const pubTotal =
      metrics.publicationBreakdown.published +
      metrics.publicationBreakdown.unpublished +
      metrics.publicationBreakdown.withdrawn;
    if (pubTotal > 0) {
      breakdowns.push({
        title: "Estado de publicación QR",
        total: pubTotal,
        items: [
          {
            label: "Publicados",
            value: metrics.publicationBreakdown.published,
            tone: "success",
          },
          {
            label: "Sin publicar",
            value: metrics.publicationBreakdown.unpublished,
            tone: "neutral",
          },
          {
            label: "Retirados",
            value: metrics.publicationBreakdown.withdrawn,
            tone: "danger",
          },
        ],
      });
    }
  }
  return breakdowns;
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
