import React, { useMemo, useState } from "react";
import { FilterBar } from "../components/FilterBar.jsx";
import {
  formatParcelName,
  formatProducerName,
  matchesSearch,
} from "../displayFormat.js";
import { ParcelLocationSummary } from "../maps/ParcelMapPreview.jsx";

const results = {
  accepted: { label: "Aprobado", tone: "success" },
  observed: { label: "Observado", tone: "warning" },
  rejected: { label: "Rechazado", tone: "danger" },
};

function lotQualityKey(lot) {
  if (lot.evaluationState === "closed") return lot.qualityResult;
  if (lot.evaluationId) return "draft";
  return "unstarted";
}

function lotQualityMeta(lot) {
  if (lot.evaluationState === "closed") {
    return (
      results[lot.qualityResult] ?? {
        label: lot.qualityResult,
        tone: "neutral",
      }
    );
  }
  if (lot.evaluationId) return { label: "Borrador", tone: "info" };
  return { label: "Sin evaluación", tone: "neutral" };
}

export function QualityLotList({
  lots,
  parcelLocations = null,
  actions,
  busy,
  pending,
  loadEvaluation,
  command,
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const items = lots ?? [];

  const statusOptions = useMemo(() => {
    const defs = [
      { value: "unstarted", label: "Sin evaluación", tone: "neutral" },
      { value: "draft", label: "Borrador", tone: "info" },
      { value: "accepted", label: "Aprobado", tone: "success" },
      { value: "observed", label: "Observado", tone: "warning" },
      { value: "rejected", label: "Rechazado", tone: "danger" },
    ];
    return defs.map((d) => ({
      ...d,
      count: items.filter((l) => lotQualityKey(l) === d.value).length,
    }));
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((l) => {
      if (statusFilter && lotQualityKey(l) !== statusFilter) return false;
      const origin = l.contributions?.[0]?.origin;
      const meta = lotQualityMeta(l);
      return matchesSearch(query, [
        l.id,
        l.totalKg,
        l.localHarvestDate,
        origin?.producerName,
        formatProducerName(origin?.producerName),
        origin?.parcelName,
        formatParcelName(origin?.parcelName),
        meta.label,
      ]);
    });
  }, [items, query, statusFilter]);

  if (!lots) return null;

  return (
    <>
      {items.length > 0 && (
        <FilterBar
          searchId="quality-lot-search"
          searchLabel="Buscar lotes en calidad"
          placeholder="Buscar por código de lote, productor, parcela o fecha…"
          query={query}
          onQueryChange={setQuery}
          statusId="quality-status-filter"
          statusLabel="Estado de calidad"
          statusValue={statusFilter}
          onStatusChange={setStatusFilter}
          statusOptions={statusOptions}
          totalCount={items.length}
          filteredCount={filtered.length}
          itemLabel="lotes"
        />
      )}

      {items.length > 0 && !filtered.length ? (
        <p className="muted">
          No hay lotes que coincidan con los filtros seleccionados.
        </p>
      ) : (
        <ul className="lot-list">
          {filtered.map((l) => {
            const meta = lotQualityMeta(l);
            const firstOrigin = l.contributions?.[0]?.origin;
            const parcelLoc = parcelLocations?.get(
              l.parcelId ?? firstOrigin?.parcelId,
            );
            return (
              <li key={l.id} data-testid="quality-lot">
                <div className="receipt-heading">
                  <h3>
                    {l.totalKg} kg · {l.localHarvestDate}
                  </h3>
                  <span className={`state-label tone-${meta.tone}`}>
                    {meta.label}
                  </span>
                </div>
                <small>{l.id}</small>
                <p>
                  <strong>
                    {formatProducerName(firstOrigin?.producerName)}
                  </strong>{" "}
                  / {formatParcelName(firstOrigin?.parcelName)}
                </p>
                {parcelLoc && (
                  <ParcelLocationSummary
                    compact
                    label="Ubicación de origen"
                    parcelName={firstOrigin?.parcelName ?? parcelLoc.parcelName}
                    producerName={
                      firstOrigin?.producerName ?? parcelLoc.producerName
                    }
                    latitude={parcelLoc.latitude}
                    longitude={parcelLoc.longitude}
                  />
                )}
                <p className="muted">{meta.label} · Despacho no autorizado</p>
                <div className="action-row">
                  {l.evaluationId ? (
                    <button
                      disabled={busy || !!pending}
                      onClick={() => loadEvaluation(l)}
                    >
                      Consultar evaluación
                    </button>
                  ) : (
                    actions.includes("quality:create") && (
                      <button
                        disabled={busy || !!pending}
                        onClick={() =>
                          command(
                            "/quality/evaluations",
                            "POST",
                            { lotId: l.id },
                            l,
                          )
                        }
                      >
                        Crear evaluación
                      </button>
                    )
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
