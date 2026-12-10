import { QualityLotList } from "./QualityLotList.jsx";
import { EvaluationOutcome } from "./EvaluationOutcome.jsx";
import React, { useEffect, useRef, useState } from "react";
import { api, listAll } from "../api.js";
import { CaptureForm } from "./CaptureForm.jsx";
import { ReceiptTemperatures } from "./ReceiptTemperatures.jsx";
import { formatCenterName } from "../displayFormat.js";
import { buildParcelLocationIndex } from "../maps/mapConfig.js";

export function Quality({ centers }) {
  const [centerId, setCenterId] = useState(centers[0].id),
    [lots, setLots] = useState(null),
    [parcelLocations, setParcelLocations] = useState(null),
    [offset, setOffset] = useState(0),
    [refresh, setRefresh] = useState(0),
    [evaluation, setEvaluation] = useState(null),
    [lot, setLot] = useState(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false),
    [pending, setPending] = useState(null);
  const focus = useRef(null);
  const actions = centers.find((c) => c.id === centerId)?.actions ?? [];
  const canReadOrigins = actions.includes("intake:read");

  useEffect(() => {
    let active = true;
    setLots(null);
    setParcelLocations(null);
    setEvaluation(null);
    setError("");
    const lotsPromise = api(
      `/quality/lots?centerId=${centerId}&offset=${offset}`,
    );
    const originsPromise = canReadOrigins
      ? listAll(
          `/intake/origins?centerId=${encodeURIComponent(centerId)}`,
        ).catch(() => [])
      : Promise.resolve(null);
    Promise.all([lotsPromise, originsPromise])
      .then(([r, origins]) => {
        if (!active) return;
        setLots(r.items);
        if (Array.isArray(origins)) {
          setParcelLocations(buildParcelLocationIndex(origins));
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [centerId, offset, refresh, canReadOrigins]);

  useEffect(() => {
    focus.current?.focus();
  }, [evaluation?.id, evaluation?.version]);

  async function loadEvaluation(selected) {
    setBusy(true);
    setError("");
    try {
      setEvaluation(await api("/quality/evaluations/" + selected.evaluationId));
      setLot(selected);
      setDirty(false);
      setNotice("");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function execute(intent) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const item = await api(intent.path, {
        method: intent.method,
        body: intent.body,
        key: intent.key,
      });
      setEvaluation(item);
      setLot(intent.lot);
      setDirty(false);
      setPending(null);
      setNotice(
        item.evaluationState === "closed"
          ? "Evaluación cerrada. Despacho no autorizado."
          : "Borrador guardado.",
      );
      setLots((old) =>
        old?.map((l) =>
          l.id === item.lotId
            ? {
                ...l,
                evaluationId: item.id,
                evaluationState: item.evaluationState,
                qualityResult: item.qualityResult,
              }
            : l,
        ),
      );
    } catch (e) {
      setError(e.message);
      if (!e.status || e.status >= 500) setPending(intent);
      else setPending(null);
    } finally {
      setBusy(false);
    }
  }

  const command = (path, method, body, selected = lot) =>
    execute({ path, method, body, lot: selected, key: crypto.randomUUID() });

  return (
    <section aria-label="Calidad por lote">
      <p className="eyebrow">04 / CONTROL DE CALIDAD</p>
      <h2 ref={focus} tabIndex={-1}>
        Control de calidad por lote
      </h2>
      <p className="lead">
        Decisión manual del responsable. Calidad e inventario son
        independientes; aprobar no autoriza despacho.
      </p>
      <label className="center-picker">
        <span>Centro de Calidad</span>
        <select
          value={centerId}
          disabled={busy || !!pending || !!evaluation}
          onChange={(e) => {
            setCenterId(e.target.value);
            setOffset(0);
          }}
        >
          {centers.map((c) => (
            <option value={c.id} key={c.id}>
              {formatCenterName(c.name)}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {pending && (
        <p role="status">
          La respuesta no pudo confirmarse.{" "}
          <button disabled={busy} onClick={() => execute(pending)}>
            Reintentar misma operación
          </button>
        </p>
      )}
      {busy && <p role="status">Procesando Calidad…</p>}
      {!evaluation ? (
        <>
          <div className="action-row" style={{ marginBottom: "1rem" }}>
            <button
              className="secondary"
              disabled={busy || !!pending}
              onClick={() => setRefresh((n) => n + 1)}
            >
              Actualizar lotes
            </button>
          </div>
          {lots === null && !error && <p role="status">Consultando lotes…</p>}
          {lots?.length === 0 && (
            <p className="muted">No hay lotes consolidados en esta página.</p>
          )}
          <QualityLotList
            lots={lots}
            parcelLocations={parcelLocations}
            actions={actions}
            busy={busy}
            pending={pending}
            loadEvaluation={loadEvaluation}
            command={command}
          />
          <div className="pagination">
            <button
              className="secondary"
              disabled={busy || !!pending || offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - 100))}
            >
              Página anterior
            </button>
            <span className="muted">Página {offset / 100 + 1}</span>
            <button
              className="secondary"
              disabled={busy || !!pending || lots?.length !== 100}
              onClick={() => setOffset((o) => o + 100)}
            >
              Página siguiente
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="action-row" style={{ marginBottom: "1rem" }}>
            <button
              className="secondary"
              disabled={busy || !!pending}
              onClick={() => {
                setEvaluation(null);
                setNotice("");
                setError("");
                setDirty(false);
              }}
            >
              {dirty ? "Volver a lotes sin guardar" : "Volver a lotes"}
            </button>
          </div>
          <div className="card" style={{ marginBottom: "1rem" }}>
            <div className="receipt-heading">
              <h3>Evaluación {evaluation.id}</h3>
              <span
                className={`badge tone-${evaluation.evaluationState === "closed" ? "success" : "info"}`}
              >
                {evaluation.evaluationState === "closed"
                  ? "Cerrada"
                  : "Borrador"}
              </span>
            </div>
            <p>
              Lote <code>{evaluation.lotId}</code> · Versión{" "}
              {evaluation.version}
            </p>
            <p className="muted">
              Descarte informativo guardado:{" "}
              <strong>
                {evaluation.discardPercentage ?? "Sin medición"}
                {evaluation.discardPercentage !== null ? " %" : ""}
              </strong>
            </p>
          </div>
          <ReceiptTemperatures
            items={evaluation.receiptTemperatures}
            missing={evaluation.missingReceiptTemperatureIds}
          />
          <CaptureForm
            key={evaluation.id + ":" + evaluation.version}
            evaluation={evaluation}
            lot={lot}
            editable={
              evaluation.evaluationState === "draft" &&
              actions.includes("quality:update")
            }
            busy={busy || !!pending}
            onDirty={() => setDirty(true)}
            onSave={(capture) =>
              command("/quality/evaluations/" + evaluation.id, "PUT", {
                expectedVersion: evaluation.version,
                ...capture,
              })
            }
          />
          <EvaluationOutcome
            evaluation={evaluation}
            actions={actions}
            busy={busy}
            pending={pending}
            dirty={dirty}
            command={command}
          />
          <div className="action-row">
            <button
              className="secondary"
              disabled={busy || !!pending}
              onClick={() =>
                loadEvaluation({ ...lot, evaluationId: evaluation.id })
              }
            >
              Consultar versión actual desde servidor
            </button>
          </div>
          <details>
            <summary>Historial de Calidad</summary>
            <ol>
              {evaluation.events.map((e) => (
                <li key={e.id}>
                  {e.kind} · v{e.version} ·{" "}
                  {new Date(e.occurredAt).toLocaleString("es-PE")}
                  <br />
                  <small>Responsable de registro: {e.actorId}</small>
                  <details>
                    <summary>Datos conservados del evento</summary>
                    <pre>{JSON.stringify(e.payload, null, 2)}</pre>
                  </details>
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
    </section>
  );
}
