import React, { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { api, listAll, setSession } from "./api.js";
import "./style.css";
import { Workspace } from "./Workspace.jsx";
import { PublicPage } from "./publication/PublicPage.jsx";
import { BrandLeafIcon, Icon } from "./components/Icons.jsx";
import { FilterBar } from "./components/FilterBar.jsx";
import {
  formatCenterName,
  formatParcelName,
  formatProducerName,
  formatRoleLabel,
  matchesSearch,
} from "./displayFormat.js";
import { performLogout } from "./sessionState.js";
import { parseDateTimeToIso } from "./measurements/dateValidation.js";
import heroCampoUrl from "./assets/hero-campo.jpg";
import { ParcelLocationPicker } from "./maps/ParcelLocationPicker.jsx";
import {
  ParcelLocationSummary,
  ParcelMapPreview,
} from "./maps/ParcelMapPreview.jsx";
import {
  formatCoordinatePair,
  isValidCoordinatePair,
} from "./maps/mapConfig.js";

export function Field({ label, hint, ...props }) {
  return (
    <div className="field-group">
      <label>
        <span>{label}</span>
        <input {...props} />
      </label>
      {hint && <p className="form-hint">{hint}</p>}
    </div>
  );
}

export function Select({ label, hint, children, ...props }) {
  return (
    <div className="field-group">
      <label>
        <span>{label}</span>
        <select {...props}>
          <option value="">Seleccionar…</option>
          {children}
        </select>
      </label>
      {hint && <p className="form-hint">{hint}</p>}
    </div>
  );
}

export function Login({ onLogin }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [showPassword, setShowPassword] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      onLogin(await api("/auth/login", { method: "POST", body: values }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="login-hero"
      style={{ backgroundImage: `url(${heroCampoUrl})` }}
      aria-label="Acceso a la plataforma"
    >
      <div className="login-hero-grid">
        <div className="login-pitch">
          <span className="hero-badge">
            <Icon name="sprout" size={16} />
            Del campo al origen
          </span>
          <h1>
            La trazabilidad empieza <span className="highlight">aquí.</span>
          </h1>
          <p className="login-lead">
            Identifica el origen y registra la cosecha, acopio, control de
            calidad, inventario y verificación QR de Palta Hass de forma segura,
            transparente y confiable.
          </p>

          <div className="hero-pillars" aria-label="Pilares de la plataforma">
            <div className="pillar-item">
              <span className="pillar-icon">
                <Icon name="shield" size={20} />
              </span>
              <span>Seguridad de datos</span>
            </div>
            <div className="pillar-item">
              <span className="pillar-icon">
                <Icon name="qr" size={20} />
              </span>
              <span>Código QR de trazabilidad</span>
            </div>
            <div className="pillar-item">
              <span className="pillar-icon">
                <Icon name="chart" size={20} />
              </span>
              <span>Información en tiempo real</span>
            </div>
            <div className="pillar-item">
              <span className="pillar-icon">
                <Icon name="handshake" size={20} />
              </span>
              <span>Apoyo al agro peruano</span>
            </div>
          </div>

          <div className="trace-chain" aria-label="Cadena de trazabilidad">
            <div className="trace-chain-title">
              <Icon name="sprout" size={16} />
              <span>Cadena de trazabilidad</span>
            </div>
            <ol className="trace-steps">
              <li>
                <span className="trace-dot">
                  <Icon name="check" size={12} />
                </span>
                <span>Origen</span>
              </li>
              <li>
                <span className="trace-dot">
                  <Icon name="check" size={12} />
                </span>
                <span>Cosecha</span>
              </li>
              <li>
                <span className="trace-dot">
                  <Icon name="check" size={12} />
                </span>
                <span>Acopio</span>
              </li>
              <li>
                <span className="trace-dot">
                  <Icon name="check" size={12} />
                </span>
                <span>Calidad</span>
              </li>
              <li>
                <span className="trace-dot pending">
                  <Icon name="truck" size={12} />
                </span>
                <span>Destino</span>
              </li>
            </ol>
          </div>
        </div>

        <div className="login-card">
          <div className="login-card-head">
            <span className="login-emblem">
              <Icon name="sprout" size={26} />
            </span>
            <h2>Iniciar sesión</h2>
            <p>Accede a tu cuenta para continuar</p>
          </div>

          <form onSubmit={submit}>
            <label htmlFor="login-email">
              <span>Correo electrónico</span>
              <div className="input-icon-group">
                <span className="field-icon">
                  <Icon name="mail" size={16} />
                </span>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="usuario@organizacion.pe"
                  required
                />
              </div>
            </label>

            <div>
              <label htmlFor="login-password">
                <span>Contraseña</span>
              </label>
              <div
                className="input-icon-group has-toggle"
                style={{ marginTop: "0.4rem" }}
              >
                <span className="field-icon">
                  <Icon name="lock" size={16} />
                </span>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? "Ocultar clave" : "Mostrar clave"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  <Icon name={showPassword ? "eye-off" : "eye"} size={18} />
                </button>
              </div>
            </div>

            <p role="alert">{error}</p>
            <button type="submit" className="login-submit" disabled={busy}>
              {busy ? "Ingresando…" : "Ingresar"}
            </button>
          </form>

          <div className="login-security-note">
            <Icon name="shield" size={18} />
            <div>
              <strong>Tu sesión está protegida</strong>
              <span>
                Autenticación con cookie segura HttpOnly, protección CSRF y
                control de acceso por rol.
              </span>
            </div>
          </div>

          <p className="login-demo-tag">
            Entorno de pruebas · Datos de ejemplo
          </p>
        </div>
      </div>
    </section>
  );
}

export function ParcelRegistryView({
  parcels,
  filteredParcels,
  visibleParcels,
  producerMap,
  producers,
  overviewParcels,
  showOverviewMap,
  onToggleOverviewMap,
  selectedParcelPreview,
  onSelectParcelPreview,
  onClosePreview,
  query,
  onQueryChange,
  producerFilter,
  onProducerFilterChange,
  safePage,
  totalPages,
  onPageChange,
  mapClient = null,
}) {
  return (
    <section className="register">
      <div className="register-header-row">
        <h2>
          Parcelas registradas <span className="count">{parcels.length}</span>
        </h2>
        {parcels.length > 0 && (
          <button
            type="button"
            className="secondary parcel-location-trigger"
            aria-expanded={showOverviewMap}
            onClick={onToggleOverviewMap}
          >
            <Icon name="map" size={15} />
            <span>
              {showOverviewMap ? "Ocultar mapa general" : "Ver mapa general"}
            </span>
          </button>
        )}
      </div>

      {showOverviewMap && parcels.length > 0 && (
        <ParcelMapPreview
          parcels={overviewParcels}
          variant="overview"
          onClose={onToggleOverviewMap}
          mapClient={mapClient}
        />
      )}

      {selectedParcelPreview && (
        <ParcelMapPreview
          parcel={{
            id: selectedParcelPreview.id,
            parcelName: selectedParcelPreview.name,
            producerName:
              producerMap.get(selectedParcelPreview.producerId) ?? "",
            latitude: selectedParcelPreview.latitude,
            longitude: selectedParcelPreview.longitude,
          }}
          onClose={onClosePreview}
          mapClient={mapClient}
        />
      )}

      {parcels.length > 0 && (
        <FilterBar
          searchId="parcel-search"
          searchLabel="Buscar parcelas"
          placeholder="Buscar por nombre de parcela, productor o coordenadas…"
          query={query}
          onQueryChange={onQueryChange}
          statusId="parcel-producer-filter"
          statusLabel="Productor"
          allLabel="Todos los productores"
          statusValue={producerFilter}
          onStatusChange={onProducerFilterChange}
          statusOptions={producers.map((pr) => ({
            value: pr.id,
            label: formatProducerName(pr.name),
            count: parcels.filter((pa) => pa.producerId === pr.id).length,
          }))}
          totalCount={parcels.length}
          filteredCount={filteredParcels.length}
          itemLabel="parcelas"
        />
      )}

      {!parcels.length ? (
        <p>Aún no hay parcelas. Registra un productor para comenzar.</p>
      ) : !visibleParcels.length ? (
        <p className="muted">
          No se encontraron parcelas con los criterios ingresados.
        </p>
      ) : (
        <>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Parcela</th>
                  <th>Productor</th>
                  <th>Coordenadas (Lat, Lon)</th>
                  <th>Mapa</th>
                </tr>
              </thead>
              <tbody>
                {visibleParcels.map((p) => {
                  const compactCoords =
                    formatCoordinatePair(
                      Number(p.latitude),
                      Number(p.longitude),
                    ) || `${p.latitude}, ${p.longitude}`;
                  return (
                    <tr key={p.id}>
                      <td>
                        <strong>{formatParcelName(p.name)}</strong>
                      </td>
                      <td>
                        {formatProducerName(
                          producerMap.get(p.producerId) ?? "",
                        )}
                      </td>
                      <td>
                        <code>{compactCoords}</code>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="secondary parcel-location-trigger"
                          onClick={() => onSelectParcelPreview(p)}
                        >
                          <Icon name="map" size={14} />
                          <span>Ver mapa</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <nav className="pagination" aria-label="Páginas de parcelas">
              <button
                type="button"
                className="secondary"
                disabled={safePage <= 1}
                onClick={() => onPageChange(Math.max(1, safePage - 1))}
              >
                Página anterior
              </button>
              <span className="muted">
                Página {safePage} de {totalPages}
              </span>
              <button
                type="button"
                className="secondary"
                disabled={safePage >= totalPages}
                onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
              >
                Página siguiente
              </button>
            </nav>
          )}
        </>
      )}

      <p className="muted" style={{ marginTop: "1rem" }}>
        La asignación de recolectores se administra desde la configuración de
        datos de ejemplo del entorno.
      </p>
    </section>
  );
}

export function HarvestOriginLocation({
  selectedParcelId,
  parcelMap,
  producerMap,
  mapClient = null,
}) {
  const selectedParcel = selectedParcelId
    ? parcelMap.get(selectedParcelId)
    : null;
  if (!selectedParcel) return null;
  return (
    <ParcelLocationSummary
      key={selectedParcel.id}
      parcelName={selectedParcel.name}
      producerName={producerMap.get(selectedParcel.producerId) ?? ""}
      latitude={selectedParcel.latitude}
      longitude={selectedParcel.longitude}
      mapClient={mapClient}
    />
  );
}

export function Admin() {
  const [producers, setProducers] = useState([]),
    [parcels, setParcels] = useState([]),
    [parcelLocation, setParcelLocation] = useState(null),
    [selectedParcelPreview, setSelectedParcelPreview] = useState(null),
    [showOverviewMap, setShowOverviewMap] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(true),
    [query, setQuery] = useState(""),
    [producerFilter, setProducerFilter] = useState(""),
    [page, setPage] = useState(1);

  const pageSize = 20;

  async function load() {
    const [p, r] = await Promise.all([
      listAll("/producers"),
      listAll("/parcels"),
    ]);
    setProducers(p);
    setParcels(r);
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, []);

  async function create(event, path) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (path === "/parcels") {
      if (!isValidCoordinatePair(parcelLocation?.lat, parcelLocation?.lng)) {
        setError(
          "Selecciona una ubicación válida en el mapa antes de guardar la parcela.",
        );
        return;
      }
      values.latitude = parcelLocation.lat;
      values.longitude = parcelLocation.lng;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const item = await api(path, { method: "POST", body: values });
      form.reset();
      if (path === "/parcels") {
        setParcelLocation(null);
      }
      setMessage("Registro guardado: " + item.name);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const producerMap = useMemo(
    () => new Map(producers.map((p) => [p.id, p.name])),
    [producers],
  );

  const filteredParcels = useMemo(() => {
    return parcels.filter((p) => {
      if (producerFilter && p.producerId !== producerFilter) return false;
      const rawProducer = producerMap.get(p.producerId) ?? "";
      return matchesSearch(query, [
        p.id,
        p.name,
        formatParcelName(p.name),
        rawProducer,
        formatProducerName(rawProducer),
        `${p.latitude}, ${p.longitude}`,
      ]);
    });
  }, [parcels, producerFilter, producerMap, query]);

  const overviewParcels = useMemo(
    () =>
      filteredParcels.map((p) => ({
        id: p.id,
        parcelName: p.name,
        producerName: producerMap.get(p.producerId) ?? "",
        latitude: p.latitude,
        longitude: p.longitude,
      })),
    [filteredParcels, producerMap],
  );

  const canSaveParcel =
    !busy &&
    producers.length > 0 &&
    isValidCoordinatePair(parcelLocation?.lat, parcelLocation?.lng);

  const totalPages = Math.max(1, Math.ceil(filteredParcels.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleParcels = filteredParcels.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  useEffect(() => {
    setPage(1);
  }, [query, producerFilter]);

  return (
    <>
      <p className="eyebrow">01 / ORIGEN</p>
      <h1>Productores y parcelas</h1>
      <p className="lead">
        Registra productores agroexportadores y georreferencia cada parcela
        antes de capturar cosechas.
      </p>
      <p role="alert">{error}</p>
      <p role="status">{message || (busy ? "Cargando…" : "")}</p>

      <div className="columns">
        <section>
          <h2>Registrar productor</h2>
          <form onSubmit={(e) => create(e, "/producers")}>
            <Field
              label="Nombre del productor"
              name="name"
              maxLength={120}
              placeholder="Ej. Fundo Agrícola El Mirador S.A.C."
              hint="Razón social o nombre comercial del productor."
              required
            />
            <button type="submit" disabled={busy}>
              Guardar productor
            </button>
          </form>
        </section>

        <section>
          <h2>Registrar parcela</h2>
          <form onSubmit={(e) => create(e, "/parcels")}>
            <Select label="Productor de la parcela" name="producerId" required>
              {producers.map((p) => (
                <option key={p.id} value={p.id}>
                  {formatProducerName(p.name)}
                </option>
              ))}
            </Select>
            <Field
              label="Nombre de la parcela"
              name="name"
              maxLength={120}
              placeholder="Ej. Parcela Hatun Pampa"
              hint="Identificador de campo o sector de cultivo."
              required
            />
            <ParcelLocationPicker
              value={parcelLocation}
              onChange={setParcelLocation}
              disabled={busy}
            />
            <button type="submit" disabled={!canSaveParcel}>
              Guardar parcela
            </button>
          </form>
        </section>
      </div>

      <ParcelRegistryView
        parcels={parcels}
        filteredParcels={filteredParcels}
        visibleParcels={visibleParcels}
        producerMap={producerMap}
        producers={producers}
        overviewParcels={overviewParcels}
        showOverviewMap={showOverviewMap}
        onToggleOverviewMap={() => {
          setShowOverviewMap((prev) => !prev);
          setSelectedParcelPreview(null);
        }}
        selectedParcelPreview={selectedParcelPreview}
        onSelectParcelPreview={(p) => {
          setShowOverviewMap(false);
          setSelectedParcelPreview(p);
        }}
        onClosePreview={() => setSelectedParcelPreview(null)}
        query={query}
        onQueryChange={setQuery}
        producerFilter={producerFilter}
        onProducerFilterChange={setProducerFilter}
        safePage={safePage}
        totalPages={totalPages}
        onPageChange={setPage}
      />
    </>
  );
}

const PRELOT_STATUS_LABELS = {
  registrado: { label: "Registrado", tone: "success" },
};

export function Harvest() {
  const [producers, setProducers] = useState([]),
    [parcels, setParcels] = useState([]),
    [lots, setLots] = useState([]),
    [producer, setProducer] = useState(""),
    [selectedParcelId, setSelectedParcelId] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true),
    [saved, setSaved] = useState(null),
    [query, setQuery] = useState(""),
    [statusFilter, setStatusFilter] = useState(""),
    [page, setPage] = useState(1);

  const attempt = useRef(null),
    confirmation = useRef(null);
  const pageSize = 25;

  async function load() {
    const [p, r, l] = await Promise.all([
      listAll("/producers"),
      listAll("/parcels"),
      listAll("/pre-lots"),
    ]);
    setProducers(p);
    setParcels(r);
    const sorted = [...l].sort(
      (a, b) =>
        new Date(b.createdAt || b.harvestedAt).getTime() -
        new Date(a.createdAt || a.harvestedAt).getTime(),
    );
    setLots(sorted);
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, []);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    delete values.producerId;
    const parsedHarvestedAt = parseDateTimeToIso(values.harvestedAt);
    if (!parsedHarvestedAt.ok) {
      setError(parsedHarvestedAt.error);
      return;
    }
    values.harvestedAt = parsedHarvestedAt.value;
    const signature = JSON.stringify(values);
    if (attempt.current?.signature !== signature)
      attempt.current = { signature, key: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      const item = await api("/pre-lots", {
        method: "POST",
        body: values,
        key: attempt.current.key,
      });
      setSaved(item);
      attempt.current = null;
      form.reset();
      setProducer("");
      setSelectedParcelId("");
      await load();
      setTimeout(() => confirmation.current?.focus(), 0);
    } catch (e) {
      setError(e.message + " Puedes reintentar con los mismos datos.");
    } finally {
      setBusy(false);
    }
  }

  const producerMap = useMemo(
    () => new Map(producers.map((p) => [p.id, p.name])),
    [producers],
  );
  const parcelMap = useMemo(
    () => new Map(parcels.map((p) => [p.id, p])),
    [parcels],
  );

  const distinctStatuses = useMemo(() => {
    const counts = new Map();
    for (const item of lots) {
      counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
    }
    return [...counts.entries()].map(([value, count]) => ({
      value,
      label: PRELOT_STATUS_LABELS[value]?.label ?? value,
      tone: PRELOT_STATUS_LABELS[value]?.tone ?? "neutral",
      count,
    }));
  }, [lots]);

  const filteredLots = useMemo(() => {
    return lots.filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false;
      const parcel = parcelMap.get(item.parcelId);
      const rawParcel = parcel?.name ?? "";
      const rawProducer = parcel
        ? (producerMap.get(parcel.producerId) ?? "")
        : "";
      return matchesSearch(query, [
        item.id,
        item.harvestId,
        rawParcel,
        formatParcelName(rawParcel),
        rawProducer,
        formatProducerName(rawProducer),
        item.quantity,
        item.unit,
        item.status,
      ]);
    });
  }, [lots, statusFilter, parcelMap, producerMap, query]);

  const totalPages = Math.max(1, Math.ceil(filteredLots.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleLots = filteredLots.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter]);

  return (
    <>
      <p className="eyebrow">02 / COSECHA EN LÍNEA</p>
      <h1>Registrar pre-lote</h1>
      <p className="lead">
        Registra la cosecha de Palta Hass con trazabilidad de parcela, fecha y
        control de idempotencia ante reintentos.
      </p>
      <p role="alert">{error}</p>
      {saved && (
        <section
          className="confirmation"
          role="status"
          tabIndex="-1"
          ref={confirmation}
        >
          <h2>Pre-lote registrado</h2>
          <p>
            Identificador <code data-testid="prelot-id">{saved.id}</code>
          </p>
          <p>
            <strong>
              {saved.quantity} {saved.unit}
            </strong>{" "}
            ·{" "}
            <span className="badge tone-success">
              {PRELOT_STATUS_LABELS[saved.status]?.label ?? saved.status}
            </span>
          </p>
        </section>
      )}

      <div className="columns">
        <section>
          <h2>Datos de cosecha</h2>
          {busy && <p role="status">Cargando…</p>}
          <form onSubmit={submit}>
            <fieldset>
              <legend>1. Origen autorizado</legend>
              <Select
                label="Productor"
                name="producerId"
                value={producer}
                onChange={(e) => {
                  setProducer(e.target.value);
                  setSelectedParcelId("");
                }}
                hint="Selecciona primero el productor para filtrar sus parcelas."
                required
              >
                {producers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {formatProducerName(p.name)}
                  </option>
                ))}
              </Select>
              <Select
                label="Parcela asignada"
                name="parcelId"
                key={producer}
                value={selectedParcelId}
                onChange={(e) => setSelectedParcelId(e.target.value)}
                required
                disabled={!producer}
                hint="Solo aparecen las parcelas asignadas a tu usuario."
              >
                {parcels
                  .filter((p) => p.producerId === producer)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {formatParcelName(p.name)}
                    </option>
                  ))}
              </Select>
              <HarvestOriginLocation
                selectedParcelId={selectedParcelId}
                parcelMap={parcelMap}
                producerMap={producerMap}
              />
            </fieldset>

            <fieldset>
              <legend>2. Registro de volumen y fecha</legend>
              <Field
                label="Fecha y hora de cosecha"
                name="harvestedAt"
                type="datetime-local"
                hint="No se admiten fechas futuras respecto al reloj del servidor."
                required
              />
              <div className="coordinates">
                <Field
                  label="Cantidad declarada"
                  name="quantity"
                  type="number"
                  min="0.001"
                  max="999999999.999"
                  step="0.001"
                  placeholder="Ej. 125.500"
                  required
                />
                <Select label="Unidad" name="unit" required>
                  <option value="kg">kg</option>
                  <option value="unidad">unidad</option>
                </Select>
              </div>
              <p className="muted" style={{ margin: "0.5rem 0 0" }}>
                Cantidad declarada en campo. El pesaje oficial se registra en
                acopio.
              </p>
            </fieldset>

            <button type="submit" disabled={busy || !parcels.length}>
              Registrar pre-lote
            </button>
          </form>
          {!busy && !parcels.length && (
            <p className="muted" style={{ marginTop: "0.75rem" }}>
              No tienes parcelas asignadas. Solicita una asignación al
              administrador.
            </p>
          )}
        </section>

        <section className="register">
          <h2>
            Registros de tus parcelas{" "}
            <span className="count">{lots.length}</span>
          </h2>

          {lots.length > 0 && (
            <FilterBar
              searchId="prelot-search"
              searchLabel="Buscar pre-lotes"
              placeholder="Buscar por código de pre-lote, productor o parcela…"
              query={query}
              onQueryChange={setQuery}
              statusId="prelot-status-filter"
              statusLabel="Estado"
              statusValue={statusFilter}
              onStatusChange={setStatusFilter}
              statusOptions={distinctStatuses}
              totalCount={lots.length}
              filteredCount={filteredLots.length}
              itemLabel="pre-lotes"
            />
          )}

          {!lots.length ? (
            <p>Aún no hay pre-lotes registrados.</p>
          ) : !visibleLots.length ? (
            <p className="muted">
              No hay pre-lotes que coincidan con tu búsqueda.
            </p>
          ) : (
            <>
              <ul>
                {visibleLots.map((p) => {
                  const parcel = parcelMap.get(p.parcelId);
                  const producerName = parcel
                    ? formatProducerName(
                        producerMap.get(parcel.producerId) ?? "",
                      )
                    : "";
                  const statusMeta = PRELOT_STATUS_LABELS[p.status] ?? {
                    label: p.status,
                    tone: "neutral",
                  };
                  return (
                    <li key={p.id}>
                      <div className="receipt-heading">
                        <strong>{formatParcelName(parcel?.name ?? "")}</strong>
                        <span className={`badge tone-${statusMeta.tone}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                      {producerName && (
                        <span className="muted">{producerName}</span>
                      )}
                      <span>
                        <strong>
                          {p.quantity} {p.unit}
                        </strong>{" "}
                        · {new Date(p.harvestedAt).toLocaleString("es-PE")}
                      </span>
                      <small>{p.id}</small>
                    </li>
                  );
                })}
              </ul>
              {totalPages > 1 && (
                <nav className="pagination" aria-label="Páginas de pre-lotes">
                  <button
                    type="button"
                    className="secondary"
                    disabled={safePage <= 1}
                    onClick={() => setPage((n) => Math.max(1, n - 1))}
                  >
                    Página anterior
                  </button>
                  <span className="muted">
                    Página {safePage} de {totalPages}
                  </span>
                  <button
                    type="button"
                    className="secondary"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((n) => Math.min(totalPages, n + 1))}
                  >
                    Página siguiente
                  </button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}

export function App() {
  const [session, setCurrentSession] = useState(null),
    [loading, setLoading] = useState(true),
    [loggingOut, setLoggingOut] = useState(false),
    [error, setError] = useState(""),
    [centers, setCenters] = useState([]);

  function acceptSession(value) {
    setSession(value);
    setCurrentSession(value);
    setError("");
    if (!value) setCenters([]);
  }

  useEffect(() => {
    api("/auth/me")
      .then(acceptSession)
      .catch((e) => {
        if (e.status !== 401) setError(e.message);
      })
      .finally(() => setLoading(false));
  }, []);

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setError("");
    try {
      const outcome = await performLogout({
        requestLogout: () => api("/auth/logout", { method: "POST", body: {} }),
        clearLocalSession: () => acceptSession(null),
      });
      if (outcome.warning) setError(outcome.warning);
    } finally {
      setLoggingOut(false);
    }
  }

  const roleText = session ? formatRoleLabel(session.user.role, centers) : "";
  const centerSummary =
    centers.length === 1
      ? formatCenterName(centers[0].name)
      : centers.length > 1
        ? `${centers.length} centros`
        : "";

  return (
    <>
      <a className="skip" href="#main">
        Ir al contenido
      </a>
      <header className="app-header">
        <div className="header-inner">
          <a className="brand" href="/">
            <BrandLeafIcon size={32} />
            <span className="brand-text">
              <span className="brand-title">
                TRAZA<span> / agrícola</span>
              </span>
              <span className="brand-subtitle">
                Trazabilidad Agrícola · Del campo al origen
              </span>
            </span>
          </a>

          {session ? (
            <div className="identity">
              <div className="profile-chip" aria-label="Perfil activo">
                <Icon name="user" size={16} />
                <div className="profile-meta">
                  <span className="profile-email">{session.user.email}</span>
                  <span className="profile-role">
                    {roleText}
                    {centerSummary ? ` · ${centerSummary}` : ""}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="secondary"
                disabled={loggingOut}
                onClick={logout}
              >
                <Icon name="logout" size={15} />
                {loggingOut ? "Cerrando sesión…" : "Cerrar sesión"}
              </button>
            </div>
          ) : (
            <span className="header-public-pill">
              <Icon name="shield" size={15} />
              Acceso seguro RBAC
            </span>
          )}
        </div>
      </header>

      <main id="main" className={!loading && !session ? "login-main" : ""}>
        {error && <p role="alert">{error}</p>}
        {loading ? (
          <p role="status">Verificando sesión…</p>
        ) : !session ? (
          <Login onLogin={acceptSession} />
        ) : (
          <Workspace
            key={session.user.id}
            user={session.user}
            onCentersLoaded={setCenters}
            origin={
              session.user.role === "admin" ? (
                <Admin />
              ) : session.user.role === "collector" ? (
                <Harvest />
              ) : null
            }
          />
        )}
      </main>

      <footer className="app-footer">
        <div className="footer-inner">
          <span>
            <strong>TRAZA / agrícola</strong> · Innovación y trazabilidad del
            campo al origen
          </span>
          <span>Entorno de pruebas · Datos de ejemplo</span>
        </div>
      </footer>
    </>
  );
}

const rootElement =
  typeof document !== "undefined" ? document.getElementById("root") : null;
if (rootElement) {
  const publicPath = /^\/q\/([^/]+)$/.exec(window.location.pathname);
  createRoot(rootElement).render(
    publicPath ? <PublicPage id={publicPath[1]} /> : <App />,
  );
}
