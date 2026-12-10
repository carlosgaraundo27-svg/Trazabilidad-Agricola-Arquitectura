import React, { useMemo, useState } from "react";
import { FilterBar } from "../components/FilterBar.jsx";
import {
  formatParcelName,
  formatProducerName,
  matchesSearch,
} from "../displayFormat.js";
import { ParcelLocationSummary } from "../maps/ParcelMapPreview.jsx";

export function Lots({ lots, receipts, parcelLocations = null }) {
  const [query, setQuery] = useState("");

  const filteredLots = useMemo(() => {
    return lots.filter((lot) => {
      const origin = lot.contributions[0]?.origin;
      const refs = lot.contributions.map(
        (a) => receipts.find((r) => r.id === a.receiptId)?.reference ?? "",
      );
      return matchesSearch(query, [
        lot.id,
        lot.totalKg,
        lot.localHarvestDate,
        origin?.producerName,
        formatProducerName(origin?.producerName),
        origin?.parcelName,
        formatParcelName(origin?.parcelName),
        ...refs,
      ]);
    });
  }, [lots, receipts, query]);

  return (
    <section aria-labelledby="lots-title" style={{ marginTop: "1.5rem" }}>
      <h2 id="lots-title">
        Lotes consolidados <span className="count">{lots.length}</span>
      </h2>

      {lots.length > 0 && (
        <FilterBar
          searchId="intake-lot-search"
          searchLabel="Buscar lotes consolidados"
          placeholder="Buscar por código de lote, referencia de recepción, productor o parcela…"
          query={query}
          onQueryChange={setQuery}
          totalCount={lots.length}
          filteredCount={filteredLots.length}
          itemLabel="lotes consolidados"
        />
      )}

      {!lots.length ? (
        <p className="muted">No hay lotes consolidados en este centro.</p>
      ) : !filteredLots.length ? (
        <p className="muted">
          No hay lotes consolidados que coincidan con tu búsqueda.
        </p>
      ) : (
        <ul className="lot-list">
          {filteredLots.map((lot) => {
            const firstOrigin = lot.contributions[0]?.origin;
            const parcelLoc = parcelLocations?.get(
              lot.parcelId ?? firstOrigin?.parcelId,
            );
            return (
              <li key={lot.id} data-testid="lot">
                <div className="receipt-heading">
                  <h3>{lot.totalKg} kg</h3>
                  <span className="state-label tone-warning">
                    Al consolidar: Pendiente de calidad · Despacho no autorizado
                  </span>
                </div>
                <p className="muted">
                  Resultado vigente: consultar en Calidad con autorización.
                </p>
                <small data-testid="lot-id">{lot.id}</small>
                <p>
                  {lot.localHarvestDate} ·{" "}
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
                <h4>Composición conservada</h4>
                <ul>
                  {lot.contributions.map((a) => (
                    <li key={a.id}>
                      <strong>{a.amountKg} kg</strong> ·{" "}
                      {receipts.find((r) => r.id === a.receiptId)?.reference ??
                        a.receiptId}
                      <br />
                      <small>
                        Pre-lote {a.origin.id}
                        <br />
                        Cosecha {a.origin.harvestId}
                        <br />
                        Parcela {a.origin.parcelId}
                        <br />
                        Productor {a.origin.producerId}
                      </small>
                    </li>
                  ))}
                </ul>
                <details>
                  <summary>Evento de consolidación</summary>
                  {lot.events.map((e) => (
                    <p key={e.id}>
                      {new Date(e.occurredAt).toLocaleString("es-PE")}
                      <br />
                      <small>
                        Actor {e.actorId}
                        <br />
                        Evento {e.id}
                      </small>
                    </p>
                  ))}
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
