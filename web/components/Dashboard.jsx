import React, { useEffect, useState } from "react";
import { listAll } from "../api.js";
import { formatCenterName, formatRoleLabel } from "../displayFormat.js";
import { Icon } from "./Icons.jsx";
import {
  computeBreakdownSegments,
  executeDashboardTasks,
} from "./dashboardMetrics.js";

/**
 * Panel principal con indicadores derivados exclusivamente de consultas reales
 * a los endpoints autorizados para el actor autenticado.
 */
export function Dashboard({ user, centers = [], views = [], onNavigate }) {
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    async function loadMetrics() {
      const result = {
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

      const tasks = [];
      const hasOriginRead = user.role === "admin" || user.role === "collector";

      if (hasOriginRead) {
        tasks.push(
          {
            label: "Productores",
            run: () =>
              listAll("/producers").then((items) => {
                result.producers = items.length;
              }),
          },
          {
            label: "Parcelas",
            run: () =>
              listAll("/parcels").then((items) => {
                result.parcels = items.length;
              }),
          },
        );
      }
      if (user.role === "collector") {
        tasks.push({
          label: "Pre-lotes",
          run: () =>
            listAll("/pre-lots").then((items) => {
              result.preLots = items.length;
            }),
        });
      }

      const byAction = (action) =>
        centers.filter((c) => c.actions?.includes(action));

      const intakeCenters = byAction("intake:read");
      if (intakeCenters.length) {
        tasks.push(
          {
            label: "Recepciones",
            run: () =>
              Promise.all(
                intakeCenters.map((c) =>
                  listAll(
                    "/intake/receipts?centerId=" + encodeURIComponent(c.id),
                  ),
                ),
              ).then((lists) => {
                const all = lists.flat();
                result.receipts = all.length;
                result.receiptBreakdown = {
                  confirmed: all.filter((r) => r.status === "confirmed").length,
                  weighed: all.filter((r) => r.status === "weighed").length,
                  pending_review: all.filter(
                    (r) => r.status === "pending_review",
                  ).length,
                };
              }),
          },
          {
            label: "Lotes",
            run: () =>
              Promise.all(
                intakeCenters.map((c) =>
                  listAll("/lots?centerId=" + encodeURIComponent(c.id)),
                ),
              ).then((lists) => {
                result.lots = lists.flat().length;
              }),
          },
        );
      }

      const qualityCenters = byAction("quality:read");
      if (qualityCenters.length) {
        tasks.push({
          label: "Calidad",
          run: () =>
            Promise.all(
              qualityCenters.map((c) =>
                listAll("/quality/lots?centerId=" + encodeURIComponent(c.id)),
              ),
            ).then((lists) => {
              const all = lists.flat();
              result.qualityLots = all.length;
              result.qualityBreakdown = {
                accepted: all.filter(
                  (l) =>
                    l.evaluationState === "closed" &&
                    l.qualityResult === "accepted",
                ).length,
                observed: all.filter(
                  (l) =>
                    l.evaluationState === "closed" &&
                    l.qualityResult === "observed",
                ).length,
                rejected: all.filter(
                  (l) =>
                    l.evaluationState === "closed" &&
                    l.qualityResult === "rejected",
                ).length,
                draft: all.filter((l) => l.evaluationState === "draft").length,
                pending: all.filter((l) => !l.evaluationId).length,
              };
            }),
        });
      }

      const inventoryCenters = byAction("inventory:read");
      if (inventoryCenters.length) {
        tasks.push({
          label: "Inventario",
          run: () =>
            Promise.all(
              inventoryCenters.map((c) =>
                listAll("/inventory?centerId=" + encodeURIComponent(c.id)),
              ),
            ).then((lists) => {
              const all = lists.flat();
              result.inventoryEntries = all.length;
              result.inventoryBreakdown = {
                released: all.filter((e) => e.disposition === "released")
                  .length,
                quarantine: all.filter((e) => e.disposition === "quarantine")
                  .length,
              };
            }),
        });
      }

      const shipmentCenters = byAction("shipment:read");
      if (shipmentCenters.length) {
        tasks.push({
          label: "Despachos",
          run: () =>
            Promise.all(
              shipmentCenters.map((c) =>
                listAll("/shipments?centerId=" + encodeURIComponent(c.id)),
              ),
            ).then((lists) => {
              const all = lists.flat();
              result.shipments = all.length;
              result.shipmentBreakdown = {
                draft: all.filter((s) => s.state === "draft").length,
                reserved: all.filter((s) => s.state === "reserved").length,
                in_transit: all.filter((s) => s.state === "in_transit").length,
                delivered: all.filter((s) => s.state === "delivered").length,
                cancelled: all.filter((s) => s.state === "cancelled").length,
              };
            }),
        });
      }

      const pubCenters = byAction("publication:read");
      if (pubCenters.length) {
        tasks.push({
          label: "Publicación QR",
          run: () =>
            Promise.all(
              pubCenters.map((c) =>
                listAll(
                  "/publications/lots?centerId=" + encodeURIComponent(c.id),
                ),
              ),
            ).then((lists) => {
              const all = lists.flat();
              result.publications = all.filter(
                (l) => l.state === "published",
              ).length;
              result.publicationBreakdown = {
                published: all.filter((l) => l.state === "published").length,
                unpublished: all.filter((l) => l.state === "unpublished")
                  .length,
                withdrawn: all.filter((l) => l.state === "withdrawn").length,
              };
            }),
        });
      }

      const summary = await executeDashboardTasks(tasks);
      return {
        data: tasks.length === 0 || summary.succeededCount > 0 ? result : null,
        errorMessage: summary.errorMessage,
      };
    }

    loadMetrics()
      .then(({ data, errorMessage }) => {
        if (!active) return;
        setMetrics(data);
        if (errorMessage) setError(errorMessage);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user.id, user.role, centers, reloadKey]);

  const roleLabel = formatRoleLabel(user.role, centers);
  const moduleViews = views.filter((v) => v.id !== "dashboard");

  const cards = [];
  if (metrics?.producers !== null && metrics?.producers !== undefined) {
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
  if (metrics?.parcels !== null && metrics?.parcels !== undefined) {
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
  if (metrics?.preLots !== null && metrics?.preLots !== undefined) {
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
  if (metrics?.receipts !== null && metrics?.receipts !== undefined) {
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
  if (metrics?.lots !== null && metrics?.lots !== undefined) {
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
  if (metrics?.qualityLots !== null && metrics?.qualityLots !== undefined) {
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
    metrics?.inventoryEntries !== null &&
    metrics?.inventoryEntries !== undefined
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
  if (metrics?.shipments !== null && metrics?.shipments !== undefined) {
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
  if (metrics?.publications !== null && metrics?.publications !== undefined) {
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

  const breakdowns = [];
  if (metrics?.receiptBreakdown && metrics.receipts > 0) {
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
  if (metrics?.qualityBreakdown && metrics.qualityLots > 0) {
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
  if (metrics?.shipmentBreakdown && metrics.shipments > 0) {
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
  if (
    metrics?.publicationBreakdown &&
    metrics.publicationBreakdown.published +
      metrics.publicationBreakdown.unpublished +
      metrics.publicationBreakdown.withdrawn >
      0
  ) {
    const pubTotal =
      metrics.publicationBreakdown.published +
      metrics.publicationBreakdown.unpublished +
      metrics.publicationBreakdown.withdrawn;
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

  return (
    <section className="dashboard" aria-label="Panel principal">
      <div className="page-header-row">
        <div>
          <p className="eyebrow">PANEL OPERATIVO · DEL CAMPO AL ORIGEN</p>
          <h1>Resumen de trazabilidad</h1>
          <p className="lead">
            Indicadores en tiempo real de los módulos habilitados para{" "}
            <strong>{roleLabel}</strong>.
          </p>
        </div>
        <button
          type="button"
          className="secondary icon-btn"
          disabled={loading}
          onClick={() => setReloadKey((k) => k + 1)}
        >
          <Icon name="refresh" size={16} />
          Actualizar indicadores
        </button>
      </div>

      {centers.length > 0 && (
        <div className="center-chips" aria-label="Centros autorizados">
          <span className="center-chips-label">Centros autorizados:</span>
          {centers.map((c) => (
            <span key={c.id} className="badge tone-success">
              {formatCenterName(c.name)}
            </span>
          ))}
        </div>
      )}

      {error && <p role="alert">{error}</p>}
      {loading && <output>Consultando indicadores reales del servidor…</output>}

      {!loading && cards.length > 0 && (
        <div className="kpi-grid" aria-label="Indicadores operativos">
          {cards.map((card) => (
            <article key={card.key} className={`kpi-card tone-${card.tone}`}>
              <div className="kpi-head">
                <span className="kpi-icon">
                  <Icon name={card.icon} size={20} />
                </span>
                <span className="kpi-label">{card.label}</span>
              </div>
              <p className="kpi-value">{card.value}</p>
              <p className="kpi-detail">{card.detail}</p>
              {onNavigate && moduleViews.some((v) => v.id === card.target) && (
                <button
                  type="button"
                  className="link-button kpi-action"
                  onClick={() => onNavigate(card.target)}
                >
                  Ir al módulo →
                </button>
              )}
            </article>
          ))}
        </div>
      )}

      {!loading && cards.length === 0 && !error && (
        <div className="empty-card">
          <p>
            No existen indicadores numéricos asignados a este perfil. Utiliza la
            navegación superior para acceder a tus operaciones habilitadas.
          </p>
        </div>
      )}

      {!loading && breakdowns.length > 0 && (
        <div className="breakdown-grid">
          {breakdowns.map((block) => (
            <section key={block.title} className="card breakdown-card">
              <h2>{block.title}</h2>
              <div
                className="stacked-bar"
                role="img"
                aria-label={`${block.title}: total ${block.total}`}
              >
                {computeBreakdownSegments(block.items, block.total)
                  .filter((it) => it.percent > 0)
                  .map((it) => (
                    <span
                      key={it.label}
                      className={`stacked-segment tone-${it.tone}`}
                      style={{ width: `${it.percent}%` }}
                      title={`${it.label}: ${it.value} (${it.percent}%)`}
                    />
                  ))}
              </div>
              <ul className="breakdown-legend">
                {block.items.map((it) => (
                  <li key={it.label}>
                    <span className={`legend-dot tone-${it.tone}`} />
                    <span className="legend-name">{it.label}</span>
                    <strong>{it.value}</strong>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {moduleViews.length > 0 && (
        <section className="card quick-access">
          <h2>Accesos rápidos autorizados</h2>
          <div className="quick-grid">
            {moduleViews.map((view) => (
              <button
                type="button"
                key={view.id}
                className="quick-tile"
                onClick={() => onNavigate(view.id)}
              >
                <span className="quick-tile-icon">
                  <Icon name={view.icon || "sprout"} size={20} />
                </span>
                <span className="quick-tile-body">
                  <strong>{view.label}</strong>
                  <small>{view.description}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
