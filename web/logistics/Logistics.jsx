import React, { useMemo, useState } from "react";
import { useLogistics } from "./useLogistics.js";
import { AdmissionForm, InventoryDetail } from "./InventoryPanel.jsx";
import { ShipmentDetail, shipmentStates } from "./ShipmentDetail.jsx";
import { LogisticsHistory } from "./LogisticsHistory.jsx";
import { FilterBar } from "../components/FilterBar.jsx";
import { formatCenterName, matchesSearch } from "../displayFormat.js";

const dispositionMeta = {
  quarantine: {
    listLabel: "Disposición: Cuarentena",
    filterLabel: "Cuarentena",
    tone: "warning",
  },
  released: {
    listLabel: "Disposición: Liberado",
    filterLabel: "Liberado",
    tone: "success",
  },
};

const shipmentTone = {
  draft: "neutral",
  reserved: "warning",
  in_transit: "info",
  delivered: "success",
  cancelled: "danger",
};

export function LogisticsDataView({
  centerId,
  data,
  actions,
  disabled,
  entries,
  filteredEntries,
  entryQuery,
  setEntryQuery,
  entryDisp,
  setEntryDisp,
  entryStatusOptions,
  shipments,
  filteredShipments,
  shipQuery,
  setShipQuery,
  shipState,
  setShipState,
  shipStatusOptions,
  offset,
  onCommand,
  onLoad,
  onChangePage,
}) {
  return (
    <>
      <div className="logistics-layout">
        {actions.includes("inventory:admit") && (
          <AdmissionForm
            key={centerId}
            lots={data.lots}
            busy={disabled}
            onCommand={onCommand}
          />
        )}
        <div>
          {actions.includes("inventory:read") && (
            <section>
              <h2>
                Existencias en el centro{" "}
                <span className="count">{entries.length}</span>
              </h2>
              {entries.length > 0 && (
                <FilterBar
                  searchId="inventory-search"
                  searchLabel="Buscar existencias"
                  placeholder="Buscar por código de lote, ID de existencia o disposición…"
                  query={entryQuery}
                  onQueryChange={setEntryQuery}
                  statusId="inventory-status-filter"
                  statusLabel="Disposición"
                  statusValue={entryDisp}
                  onStatusChange={setEntryDisp}
                  statusOptions={entryStatusOptions}
                  totalCount={entries.length}
                  filteredCount={filteredEntries.length}
                  itemLabel="existencias"
                />
              )}
              {!entries.length ? (
                <p className="muted">
                  No hay entradas de inventario en esta página.
                </p>
              ) : !filteredEntries.length ? (
                <p className="muted">
                  No hay existencias que coincidan con tu búsqueda.
                </p>
              ) : (
                <ul>
                  {filteredEntries.map((e) => {
                    const dMeta = dispositionMeta[e.disposition] ?? {
                      listLabel: `Disposición: ${e.disposition}`,
                      tone: "neutral",
                    };
                    return (
                      <li key={e.id}>
                        <div className="receipt-heading">
                          <strong>Lote {e.lotId}</strong>
                          <span className={`badge tone-${dMeta.tone}`}>
                            {dMeta.listLabel}
                          </span>
                        </div>
                        <span>
                          {e.onHandKg} kg en centro · {e.reservedKg} kg
                          reservados
                        </span>
                        <div className="action-row">
                          <button
                            type="button"
                            className="secondary"
                            disabled={disabled}
                            onClick={() => onLoad("entry", e.id)}
                          >
                            Consultar inventario
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
          {actions.includes("shipment:read") && (
            <section>
              <h2>
                Despachos del centro{" "}
                <span className="count">{shipments.length}</span>
              </h2>
              {shipments.length > 0 && (
                <FilterBar
                  searchId="shipment-search"
                  searchLabel="Buscar despachos"
                  placeholder="Buscar por código de lote o despacho…"
                  query={shipQuery}
                  onQueryChange={setShipQuery}
                  statusId="shipment-status-filter"
                  statusLabel="Estado del despacho"
                  statusValue={shipState}
                  onStatusChange={setShipState}
                  statusOptions={shipStatusOptions}
                  totalCount={shipments.length}
                  filteredCount={filteredShipments.length}
                  itemLabel="despachos"
                />
              )}
              {!shipments.length ? (
                <p className="muted">No hay despachos en esta página.</p>
              ) : !filteredShipments.length ? (
                <p className="muted">
                  No hay despachos que coincidan con tu búsqueda.
                </p>
              ) : (
                <ul>
                  {filteredShipments.map((s) => (
                    <li key={s.id} data-testid="shipment-row">
                      <div className="receipt-heading">
                        <strong>Lote {s.lotId}</strong>
                        <span
                          className={`badge tone-${shipmentTone[s.state] ?? "neutral"}`}
                        >
                          {s.quantityKg} kg · {shipmentStates[s.state]}
                        </span>
                      </div>
                      <div className="action-row">
                        <button
                          type="button"
                          className="secondary"
                          disabled={disabled}
                          onClick={() => onLoad("shipment", s.id)}
                        >
                          Consultar despacho
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
      <nav className="pagination" aria-label="Páginas de logística">
        <button
          type="button"
          className="secondary"
          disabled={disabled || offset === 0}
          onClick={() => onChangePage(offset - 100)}
        >
          Página anterior
        </button>
        <span className="muted">Página {offset / 100 + 1}</span>
        <button
          type="button"
          className="secondary"
          disabled={
            disabled ||
            ![data.lots, data.entries, data.shipments].some(
              (rows) => rows.length === 100,
            )
          }
          onClick={() => onChangePage(offset + 100)}
        >
          Página siguiente
        </button>
      </nav>
    </>
  );
}

export function Logistics({ centers }) {
  const {
    centerId,
    offset,
    data,
    selection,
    history,
    busy,
    error,
    notice,
    pending,
    confirmation,
    actions,
    disabled,
    load,
    execute,
    command,
    refresh,
    showHistory,
    changeCenter,
    changePage,
  } = useLogistics(centers);

  const [entryQuery, setEntryQuery] = useState("");
  const [entryDisp, setEntryDisp] = useState("");
  const [shipQuery, setShipQuery] = useState("");
  const [shipState, setShipState] = useState("");

  const entries = data?.entries ?? [];
  const shipments = data?.shipments ?? [];

  const entryStatusOptions = useMemo(
    () =>
      Object.entries(dispositionMeta).map(([value, meta]) => ({
        value,
        label: meta.filterLabel,
        tone: meta.tone,
        count: entries.filter((e) => e.disposition === value).length,
      })),
    [entries],
  );

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (entryDisp && e.disposition !== entryDisp) return false;
      return matchesSearch(entryQuery, [
        e.id,
        e.lotId,
        e.disposition,
        dispositionMeta[e.disposition]?.filterLabel,
      ]);
    });
  }, [entries, entryQuery, entryDisp]);

  const shipStatusOptions = useMemo(
    () =>
      Object.entries(shipmentStates).map(([value, label]) => ({
        value,
        label: `Estado: ${label}`,
        tone: shipmentTone[value] ?? "neutral",
        count: shipments.filter((s) => s.state === value).length,
      })),
    [shipments],
  );

  const filteredShipments = useMemo(() => {
    return shipments.filter((s) => {
      if (shipState && s.state !== shipState) return false;
      return matchesSearch(shipQuery, [
        s.id,
        s.lotId,
        s.state,
        shipmentStates[s.state],
        s.quantityKg,
      ]);
    });
  }, [shipments, shipQuery, shipState]);

  return (
    <section aria-label="Administración logística">
      <p className="eyebrow">06 / EXISTENCIAS Y ENTREGA</p>
      <h1>Inventario y despachos</h1>
      <p className="lead">
        Admite, libera y reserva cada lote completo. Confirma su salida y
        entrega conservando cantidades y origen.
      </p>
      <label className="center-picker">
        <span>Centro logístico</span>
        <select
          value={centerId}
          disabled={disabled}
          onChange={(e) => {
            changeCenter(e.target.value);
            setEntryQuery("");
            setEntryDisp("");
            setShipQuery("");
            setShipState("");
          }}
        >
          {centers.map((c) => (
            <option key={c.id} value={c.id}>
              {formatCenterName(c.name)}
            </option>
          ))}
        </select>
      </label>
      <p role="alert">{error}</p>
      <output ref={confirmation} tabIndex="-1">
        {busy ? "Procesando…" : notice}
      </output>
      {pending && (
        <div className="confirmation">
          <p>
            No se conoce el resultado de la solicitud. Reintenta la misma
            operación antes de iniciar otra.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => execute(pending)}
          >
            Reintentar misma operación
          </button>
        </div>
      )}
      <div className="action-row" style={{ marginBottom: "1rem" }}>
        <button
          type="button"
          className="secondary"
          disabled={disabled}
          onClick={refresh}
        >
          Actualizar inventario y despachos
        </button>
      </div>
      {selection?.kind === "entry" && (
        <InventoryDetail
          key={selection.item.id + ":" + selection.item.version}
          item={selection.item}
          actions={actions}
          busy={disabled}
          onCommand={command}
          onHistory={showHistory}
        />
      )}
      {selection?.kind === "shipment" && (
        <ShipmentDetail
          key={selection.item.id + ":" + selection.item.version}
          item={selection.item}
          actions={actions}
          busy={disabled}
          onCommand={command}
          onHistory={showHistory}
        />
      )}
      {data && (
        <LogisticsDataView
          centerId={centerId}
          data={data}
          actions={actions}
          disabled={disabled}
          entries={entries}
          filteredEntries={filteredEntries}
          entryQuery={entryQuery}
          setEntryQuery={setEntryQuery}
          entryDisp={entryDisp}
          setEntryDisp={setEntryDisp}
          entryStatusOptions={entryStatusOptions}
          shipments={shipments}
          filteredShipments={filteredShipments}
          shipQuery={shipQuery}
          setShipQuery={setShipQuery}
          shipState={shipState}
          setShipState={setShipState}
          shipStatusOptions={shipStatusOptions}
          offset={offset}
          onCommand={command}
          onLoad={load}
          onChangePage={changePage}
        />
      )}
      {history && (
        <LogisticsHistory
          history={history}
          busy={disabled}
          onPage={(page) => showHistory(history.kind, history.id, page)}
        />
      )}
    </section>
  );
}
