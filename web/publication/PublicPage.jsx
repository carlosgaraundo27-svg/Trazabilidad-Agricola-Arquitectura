import React, { useEffect, useState } from "react";
import { BrandLeafIcon, Icon } from "../components/Icons.jsx";

const stageNames = {
  harvest: "Cosecha",
  reception: "Recepción",
  consolidation: "Consolidación",
};

export function PublicPage({ id }) {
  const [item, setItem] = useState(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setItem(null);
    setError("");
    fetch("/api/public/v1/lots/" + encodeURIComponent(id), {
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok)
          throw Error(
            r.status === 404
              ? "Esta trazabilidad no está disponible."
              : r.status === 429
                ? "Demasiadas consultas. Intenta de nuevo en un minuto."
                : "No pudimos consultar la trazabilidad. Intenta de nuevo.",
          );
        const value = await r.json();
        if (!controller.signal.aborted) setItem(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [id, revision]);

  useEffect(() => {
    const onVisibility = () => {
      setItem(null);
      if (document.visibilityState === "visible") setRevision((n) => n + 1);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  return (
    <>
      <a className="skip" href="#public-main">
        Ir al contenido
      </a>
      <header className="app-header">
        <div className="header-inner">
          <a className="brand" href="/">
            <BrandLeafIcon size={30} />
            <span className="brand-text">
              <span className="brand-title">
                TRAZA<span> / agrícola</span>
              </span>
              <span className="brand-subtitle">
                Trazabilidad Agrícola · Del campo al origen
              </span>
            </span>
          </a>
          <span className="header-public-pill">
            <Icon name="qr" size={15} />
            Consulta pública
          </span>
        </div>
      </header>
      <main id="public-main" className="public-journey">
        {error ? (
          <div className="card">
            <p className="eyebrow">DEL LOTE A SU RECORRIDO</p>
            <h1>Trazabilidad no disponible</h1>
            <p role="alert">{error}</p>
          </div>
        ) : !item ? (
          <div className="card">
            <p className="eyebrow">DEL LOTE A SU RECORRIDO</p>
            <h1>Consulta de trazabilidad</h1>
            <output>Consultando publicación vigente…</output>
          </div>
        ) : (
          <>
            <section className="public-hero-card">
              <p className="eyebrow">DEL LOTE A SU RECORRIDO</p>
              <h1>Lote {item.lotCode}</h1>
              <p>Etapas y descripciones públicas revisadas por el centro.</p>
              <span className="public-verified-chip">
                <Icon name="shield" size={15} />
                Información pública verificada · {item.stages.length} etapa(s)
              </span>
            </section>
            <ol className="public-timeline">
              {item.stages.map((s, index) => (
                <li key={s.stage + ":" + s.date + ":" + index}>
                  <div>
                    <span className="eyebrow">{stageNames[s.stage]}</span>
                    <h2>
                      <time dateTime={s.date}>
                        {s.date.split("-").reverse().join("/")}
                      </time>
                    </h2>
                  </div>
                  <p>{s.description}</p>
                </li>
              ))}
            </ol>
          </>
        )}
        <div className="action-row">
          <button
            className="secondary"
            onClick={() => setRevision((n) => n + 1)}
          >
            <Icon name="refresh" size={15} />
            Actualizar consulta
          </button>
        </div>
        <aside className="public-scope">
          <h2>Sobre esta consulta</h2>
          <p>
            La publicación de trazabilidad no equivale a aprobar la calidad del
            lote.
          </p>
          <p className="muted">
            Entorno de pruebas · Datos de ejemplo · Sin validación agrícola.
          </p>
        </aside>
      </main>
      <footer className="app-footer">
        <div className="footer-inner">
          <span>
            <strong>TRAZA / agrícola</strong> · Consulta pública verificable
          </span>
          <span>Entorno de pruebas · Datos de ejemplo</span>
        </div>
      </footer>
    </>
  );
}
