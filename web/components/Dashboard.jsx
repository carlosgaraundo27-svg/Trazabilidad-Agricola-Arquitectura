import React, { useEffect, useState } from "react";
import { listAll } from "../api.js";
import { formatCenterName, formatRoleLabel } from "../displayFormat.js";
import { Icon } from "./Icons.jsx";
import {
  buildDashboardBreakdowns,
  buildDashboardCards,
  computeBreakdownSegments,
  loadDashboardMetrics,
} from "./dashboardMetrics.js";

export function DashboardView({
  roleLabel,
  centers = [],
  moduleViews = [],
  metrics,
  loading,
  error,
  onReload,
  onNavigate,
}) {
  const cards = buildDashboardCards(metrics);
  const breakdowns = buildDashboardBreakdowns(metrics);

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
          onClick={onReload}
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

    loadDashboardMetrics({ user, centers, fetchList: listAll })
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

  return (
    <DashboardView
      roleLabel={formatRoleLabel(user.role, centers)}
      centers={centers}
      moduleViews={views.filter((v) => v.id !== "dashboard")}
      metrics={metrics}
      loading={loading}
      error={error}
      onReload={() => setReloadKey((k) => k + 1)}
      onNavigate={onNavigate}
    />
  );
}
