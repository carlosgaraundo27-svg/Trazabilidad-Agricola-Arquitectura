import React, { useMemo, useState } from "react";
import { FilterBar } from "../components/FilterBar.jsx";
import {
  formatParcelName,
  formatProducerName,
  matchesSearch,
} from "../displayFormat.js";
import { ParcelLocationSummary } from "../maps/ParcelMapPreview.jsx";

const states = {
  weighed: { label: "Pesada", tone: "info" },
  pending_review: { label: "Pendiente de revisión", tone: "warning" },
  confirmed: { label: "Confirmada", tone: "success" },
};

export function ReceiptList({
  receipts,
  parcelLocations = null,
  actions,
  user,
  busy,
  selected,
  onSelect,
  onCommand,
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const statusOptions = useMemo(
    () =>
      Object.entries(states).map(([value, meta]) => ({
        value,
        label: meta.label,
        tone: meta.tone,
        count: receipts.filter((r) => r.status === value).length,
      })),
    [receipts],
  );

  const filtered = useMemo(() => {
    return receipts.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      return matchesSearch(query, [
        r.id,
        r.reference,
        r.preLotId,
        r.origin.harvestId,
        r.origin.producerName,
        formatProducerName(r.origin.producerName),
        r.origin.parcelName,
        formatParcelName(r.origin.parcelName),
        r.origin.localHarvestDate,
        states[r.status]?.label,
      ]);
    });
  }, [receipts, query, statusFilter]);

  return (
    <section aria-labelledby="receipts-title">
      <h2 id="receipts-title">
        Recepciones y saldos <span className="count">{receipts.length}</span>
      </h2>

      {receipts.length > 0 && (
        <FilterBar
          searchId="receipt-search"
          searchLabel="Buscar recepciones"
          placeholder="Buscar por referencia, código de pre-lote, productor o parcela…"
          query={query}
          onQueryChange={setQuery}
          statusId="receipt-status-filter"
          statusLabel="Estado de recepción"
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
          statusOptions={statusOptions}
          totalCount={receipts.length}
          filteredCount={filtered.length}
          itemLabel="recepciones"
        />
      )}

      {!receipts.length ? (
        <p className="muted">No hay recepciones en este centro.</p>
      ) : !filtered.length ? (
        <p className="muted">
          No hay recepciones que coincidan con los filtros actuales.
        </p>
      ) : (
        <ul className="receipt-list">
          {filtered.map((r) => {
            const stateMeta = states[r.status] ?? {
              label: r.status,
              tone: "neutral",
            };
            return (
              <li key={r.id} data-testid={"receipt-" + r.reference}>
                <div className="receipt-heading">
                  <h3>{r.reference}</h3>
                  <span className={`state-label tone-${stateMeta.tone}`}>
                    {stateMeta.label}
                  </span>
                </div>
                <p>
                  <strong>{formatProducerName(r.origin.producerName)}</strong> /{" "}
                  {formatParcelName(r.origin.parcelName)} ·{" "}
                  {r.origin.localHarvestDate}
                </p>
                {parcelLocations?.get(r.origin.parcelId) && (
                  <ParcelLocationSummary
                    compact
                    label="Origen"
                    parcelName={r.origin.parcelName}
                    producerName={r.origin.producerName}
                    latitude={parcelLocations.get(r.origin.parcelId).latitude}
                    longitude={parcelLocations.get(r.origin.parcelId).longitude}
                  />
                )}
                <dl className="weights">
                  <div>
                    <dt>Declarado</dt>
                    <dd>
                      {r.origin.quantity} {r.origin.unit}
                    </dd>
                  </div>
                  <div>
                    <dt>Bruto / tara</dt>
                    <dd>
                      {r.grossKg} / {r.tareKg} kg
                    </dd>
                  </div>
                  <div>
                    <dt>Neto recibido</dt>
                    <dd>{r.netKg} kg</dd>
                  </div>
                  <div>
                    <dt>Saldo habilitado disponible</dt>
                    <dd>{r.availableKg} kg</dd>
                  </div>
                </dl>
                {r.reviewReason && (
                  <p className="discrepancy">
                    {r.differenceKg === null
                      ? "Dimensiones distintas; sin conversión."
                      : "Diferencia registrada: " +
                        r.differenceKg +
                        " kg."}{" "}
                    {r.review
                      ? "Revisión independiente aprobada."
                      : "Requiere revisión independiente."}
                  </p>
                )}
                {r.originalTemperature ? (
                  <p>
                    Temperatura original: {r.originalTemperature.value} °C
                    <br />
                    Procedencia: {r.originalTemperature.provenance}
                    <br />
                    Responsable de registro: {r.originalTemperature.recordedBy}
                  </p>
                ) : (
                  <p className="muted">
                    Sin temperatura original documentada. Calidad no podrá
                    cerrar este lote.
                  </p>
                )}
                {r.review && (
                  <p>
                    Motivo de aprobación: {r.review.note}
                    <br />
                    <small>Responsable: {r.review.approvedBy}</small>
                  </p>
                )}
                {r.status === "pending_review" &&
                  actions.includes("intake:review") &&
                  (r.capturedBy === user.id ? (
                    <p className="muted">
                      Otra persona debe revisar esta captura.
                    </p>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onCommand(
                          `/intake/receipts/${r.id}/reviews`,
                          { note: new FormData(e.currentTarget).get("note") },
                          "Revisión aprobada",
                        );
                      }}
                    >
                      <label>
                        Motivo de revisión de {r.reference}
                        <textarea
                          name="note"
                          rows={2}
                          maxLength={500}
                          required
                          disabled={busy}
                        />
                      </label>
                      <button type="submit" disabled={busy}>
                        Aprobar discrepancia
                      </button>
                    </form>
                  ))}
                {r.status === "weighed" &&
                  actions.includes("intake:confirm") && (
                    <div className="action-row">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onCommand(
                            `/intake/receipts/${r.id}/confirmation`,
                            {},
                            "Recepción confirmada",
                          )
                        }
                      >
                        Confirmar recepción
                      </button>
                    </div>
                  )}
                {actions.includes("lot:consolidate") &&
                  r.availableKg !== "0.000" && (
                    <label className="selection">
                      <input
                        type="checkbox"
                        checked={selected.includes(r.id)}
                        onChange={(e) => onSelect(r.id, e.target.checked)}
                        disabled={busy}
                      />
                      Aportar recepción {r.reference} completa ({r.availableKg}{" "}
                      kg)
                    </label>
                  )}
                <small>
                  Recepción: {r.id}
                  <br />
                  Pre-lote: {r.preLotId}
                  <br />
                  Cosecha: {r.origin.harvestId}
                </small>
                <details>
                  <summary>Historial de recepción</summary>
                  <ul>
                    {r.events.map((e) => (
                      <li key={e.id}>
                        {e.kind} ·{" "}
                        {new Date(e.occurredAt).toLocaleString("es-PE")}
                        <br />
                        <small>{e.actorId}</small>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
