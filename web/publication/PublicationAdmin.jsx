import React, { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { PublicationEditor } from "./PublicationEditor.jsx";
import { FilterBar } from "../components/FilterBar.jsx";
import { formatCenterName, matchesSearch } from "../displayFormat.js";
import { computePublicationPagination } from "./publicationPagination.js";

const PUB_STATES = {
  published: { label: "Publicado", tone: "success" },
  unpublished: { label: "Sin publicar", tone: "neutral" },
  withdrawn: { label: "Retirado", tone: "danger" },
};

export function PublicationListView({
  lots,
  loadingList,
  error,
  busy,
  pending,
  query,
  onQueryChange,
  statusFilter,
  onStatusChange,
  statusOptions,
  filteredLots,
  pagination,
  onRefresh,
  onSelectLot,
  onChangeOffset,
}) {
  const lotItems = lots ?? [];
  return (
    <>
      <div className="action-row" style={{ marginBottom: "1rem" }}>
        <button
          type="button"
          className="secondary"
          disabled={busy || loadingList || !!pending}
          onClick={onRefresh}
        >
          Actualizar lotes
        </button>
      </div>
      {loadingList && lots === null && !error && (
        <output>Consultando lotes…</output>
      )}
      {lotItems.length > 0 && (
        <FilterBar
          searchId="pub-lot-search"
          searchLabel="Buscar lotes de publicación"
          placeholder="Buscar por código público o identificador de lote…"
          query={query}
          onQueryChange={onQueryChange}
          statusId="pub-status-filter"
          statusLabel="Estado de publicación"
          statusValue={statusFilter}
          onStatusChange={onStatusChange}
          statusOptions={statusOptions}
          totalCount={lotItems.length}
          filteredCount={filteredLots.length}
          itemLabel="lotes"
        />
      )}
      {!loadingList && lots?.length === 0 && (
        <p className="muted">No hay lotes en esta página.</p>
      )}
      {lotItems.length > 0 && !filteredLots.length ? (
        <p className="muted">
          No hay lotes que coincidan con los filtros seleccionados.
        </p>
      ) : (
        <ul className="lot-list">
          {filteredLots.map((l) => {
            const st = PUB_STATES[l.state] ?? {
              label: l.state,
              tone: "neutral",
            };
            return (
              <li key={l.id}>
                <div className="receipt-heading">
                  <h3>{l.lotCode ?? l.id}</h3>
                  <span className={`state-label tone-${st.tone}`}>
                    {st.label}
                  </span>
                </div>
                <small>{l.id}</small>
                <div className="action-row">
                  <button
                    type="button"
                    disabled={busy || loadingList || !!pending}
                    onClick={() => onSelectLot(l.id)}
                  >
                    Administrar {l.id}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="pagination">
        <button
          type="button"
          className="secondary"
          disabled={!pagination.canPrev}
          onClick={() => onChangeOffset(pagination.prevOffset)}
        >
          Página anterior
        </button>
        <span className="muted">Página {pagination.page}</span>
        <button
          type="button"
          className="secondary"
          disabled={!pagination.canNext}
          onClick={() => onChangeOffset(pagination.nextOffset)}
        >
          Página siguiente
        </button>
      </div>
    </>
  );
}

export function PublicationDetailView({
  item,
  actions,
  busy,
  pending,
  onBack,
  onCommand,
  onReloadCurrent,
}) {
  return (
    <>
      <div className="action-row" style={{ marginBottom: "1rem" }}>
        <button
          type="button"
          className="secondary"
          disabled={busy || !!pending}
          onClick={onBack}
        >
          Volver a lotes
        </button>
      </div>
      <h3>Lote {item.lotId}</h3>
      <PublicationEditor
        item={item}
        actions={actions}
        busy={busy}
        pending={pending}
        onCommand={onCommand}
      />
      <div className="action-row">
        <button
          type="button"
          className="secondary"
          disabled={busy || !!pending}
          onClick={onReloadCurrent}
        >
          Consultar versión actual
        </button>
      </div>
    </>
  );
}

export function PublicationAdmin({ centers }) {
  const [centerId, setCenterId] = useState(centers[0].id),
    [lots, setLots] = useState(null),
    [loadingList, setLoadingList] = useState(true),
    [offset, setOffset] = useState(0),
    [revision, setRevision] = useState(0),
    [item, setItem] = useState(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [pending, setPending] = useState(null),
    [query, setQuery] = useState(""),
    [statusFilter, setStatusFilter] = useState("");
  const inFlight = useRef(false);
  const actions = centers.find((c) => c.id === centerId)?.actions ?? [];

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    setLots(null);
    setError("");
    api(
      `/publications/lots?centerId=${encodeURIComponent(centerId)}&offset=${offset}`,
    )
      .then((r) => {
        if (active) setLots(r.items);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [centerId, offset, revision]);

  async function load(id) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setItem(await api("/publications/lots/" + encodeURIComponent(id)));
    } catch (e) {
      setItem(null);
      setError(e.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function execute(intent) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api(intent.path, {
        method: "POST",
        body: intent.body,
        key: intent.key,
      });
      setItem(result);
      setPending(null);
      setNotice(
        result.state === "withdrawn"
          ? "Publicación retirada."
          : "Publicación confirmada.",
      );
    } catch (e) {
      setError(e.message);
      setPending(!e.status || e.status >= 500 ? intent : null);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function discardPendingAndReload() {
    setPending(null);
    setError("");
    if (item?.lotId) {
      void load(item.lotId);
    } else {
      setRevision((n) => n + 1);
    }
  }

  const lotItems = lots ?? [];
  const pagination = computePublicationPagination({
    offset,
    itemCount: lotItems.length,
    busy,
    loading: loadingList,
    pending,
  });

  const statusOptions = useMemo(
    () =>
      Object.entries(PUB_STATES).map(([value, meta]) => ({
        value,
        label: meta.label,
        tone: meta.tone,
        count: lotItems.filter((l) => l.state === value).length,
      })),
    [lotItems],
  );

  const filteredLots = useMemo(() => {
    return lotItems.filter((l) => {
      if (statusFilter && l.state !== statusFilter) return false;
      return matchesSearch(query, [
        l.id,
        l.lotCode,
        l.state,
        PUB_STATES[l.state]?.label,
      ]);
    });
  }, [lotItems, query, statusFilter]);

  return (
    <section aria-label="Administración de publicación">
      <p className="eyebrow">05 / TRAZABILIDAD PÚBLICA Y QR</p>
      <h2>Publicación de trazabilidad</h2>
      <p className="lead">
        Revisa y aprueba únicamente la información que podrá consultar cualquier
        persona con el QR.
      </p>
      <label className="center-picker">
        <span>Centro de publicación</span>
        <select
          value={centerId}
          disabled={busy || loadingList || !!pending || !!item}
          onChange={(e) => {
            setCenterId(e.target.value);
            setOffset(0);
            setQuery("");
            setStatusFilter("");
          }}
        >
          {centers.map((c) => (
            <option key={c.id} value={c.id}>
              {formatCenterName(c.name)}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {notice && <output>{notice}</output>}
      {busy && <output>Procesando publicación…</output>}
      {pending && (
        <output>
          No se pudo confirmar la respuesta.{" "}
          <button
            type="button"
            disabled={busy}
            onClick={() => execute(pending)}
          >
            Reintentar misma operación
          </button>{" "}
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={discardPendingAndReload}
          >
            Descartar reintento y consultar estado
          </button>
        </output>
      )}
      {!item ? (
        <PublicationListView
          lots={lots}
          loadingList={loadingList}
          error={error}
          busy={busy}
          pending={pending}
          query={query}
          onQueryChange={setQuery}
          statusFilter={statusFilter}
          onStatusChange={setStatusFilter}
          statusOptions={statusOptions}
          filteredLots={filteredLots}
          pagination={pagination}
          onRefresh={() => setRevision((n) => n + 1)}
          onSelectLot={(id) => load(id)}
          onChangeOffset={setOffset}
        />
      ) : (
        <PublicationDetailView
          item={item}
          actions={actions}
          busy={busy}
          pending={pending}
          onBack={() => {
            setItem(null);
            setNotice("");
            setRevision((n) => n + 1);
          }}
          onCommand={(action, body) =>
            execute({
              path:
                "/publications/lots/" +
                item.lotId +
                (action === "withdrawal" ? "/withdrawal" : ""),
              body,
              key: crypto.randomUUID(),
            })
          }
          onReloadCurrent={() => load(item.lotId)}
        />
      )}
    </section>
  );
}
