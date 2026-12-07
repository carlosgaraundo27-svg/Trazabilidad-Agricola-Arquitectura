import React, { useEffect, useState } from "react";
import { api } from "./api.js";
import { Intake } from "./intake/Intake.jsx";
import { Quality } from "./quality/Quality.jsx";
import { PublicationAdmin } from "./publication/PublicationAdmin.jsx";
import { Logistics } from "./logistics/Logistics.jsx";
import { ShipmentReport } from "./reports/ShipmentReport.jsx";
import { Dashboard } from "./components/Dashboard.jsx";
import { Icon } from "./components/Icons.jsx";

export function Workspace({ user, origin, onCentersLoaded }) {
  const [centers, setCenters] = useState(null),
    [error, setError] = useState(""),
    [tab, setTab] = useState(origin ? "origin" : null);

  useEffect(() => {
    let active = true;
    api("/intake/centers")
      .then((r) => {
        if (active) {
          setCenters(r.items);
          onCentersLoaded?.(r.items);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [onCentersLoaded]);

  const scoped = (action) =>
    centers?.filter((c) => c.actions.includes(action)) ?? [];
  const intake = scoped("intake:read"),
    quality = scoped("quality:read"),
    publication = scoped("publication:read");
  const logistics =
    centers?.filter(
      (c) =>
        c.actions.includes("inventory:read") ||
        c.actions.includes("shipment:read"),
    ) ?? [];
  const reporting = scoped("shipment:read");

  const operationalViews = [];
  if (logistics.length)
    operationalViews.push({
      id: "logistics",
      label: "Inventario y despachos",
      icon: "truck",
      description: "Existencias, cuarentena, reservas y salidas",
      content: <Logistics centers={logistics} />,
    });
  if (origin)
    operationalViews.push({
      id: "origin",
      label:
        user.role === "admin"
          ? "Productores y parcelas"
          : "Cosecha y pre-lotes",
      icon: "sprout",
      description:
        user.role === "admin"
          ? "Registro de productores y georreferenciación"
          : "Captura de cosecha y seguimiento de pre-lotes",
      content: origin,
    });
  if (reporting.length)
    operationalViews.push({
      id: "reports",
      label: "Reportes operativos",
      icon: "chart",
      description: "Salidas y entregas por centro y rango UTC",
      content: <ShipmentReport key={user.id} centers={reporting} />,
    });
  if (intake.length)
    operationalViews.push({
      id: "intake",
      label: "Acopio",
      icon: "box",
      description: "Recepción, pesaje, discrepancias y consolidación",
      content: <Intake user={user} centers={intake} />,
    });
  if (quality.length)
    operationalViews.push({
      id: "quality",
      label: "Calidad",
      icon: "clipboard",
      description: "Mediciones de lote, temperaturas y cierre manual",
      content: <Quality key={user.id} centers={quality} />,
    });
  if (publication.length)
    operationalViews.push({
      id: "publication",
      label: "Publicación QR",
      icon: "qr",
      description: "Aprobación de vista pública, códigos QR y retiro",
      content: <PublicationAdmin centers={publication} />,
    });

  const defaultOperationalId = operationalViews[0]?.id ?? null;
  const views =
    operationalViews.length > 0
      ? [
          {
            id: "dashboard",
            label: "Inicio",
            icon: "home",
            description: "Indicadores reales y accesos rápidos",
            content: (
              <Dashboard
                user={user}
                centers={centers ?? []}
                views={operationalViews}
                onNavigate={setTab}
              />
            ),
          },
          ...operationalViews,
        ]
      : [];

  const active = tab ?? defaultOperationalId;
  const current = views.find((view) => view.id === active);

  return (
    <>
      {error && <p role="alert">{error}</p>}
      {centers === null && !error && (
        <output>Consultando centros autorizados…</output>
      )}
      {views.length > 0 && (
        <nav className="workspace-tabs" aria-label="Área de trabajo">
          {views.map((view) => (
            <button
              type="button"
              key={view.id}
              className="nav-tab"
              aria-pressed={active === view.id}
              onClick={() => setTab(view.id)}
            >
              <Icon name={view.icon} size={16} />
              <span>{view.label}</span>
            </button>
          ))}
        </nav>
      )}
      {current?.content}
      {centers && views.length === 0 && (
        <div className="empty-card">
          <p>Tu cuenta no tiene operaciones habilitadas en este recorrido.</p>
        </div>
      )}
    </>
  );
}
