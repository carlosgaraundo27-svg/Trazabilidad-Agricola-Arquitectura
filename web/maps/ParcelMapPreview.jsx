import React, { useEffect, useMemo, useState } from "react";
import { Icon } from "../components/Icons.jsx";
import { formatParcelName, formatProducerName } from "../displayFormat.js";
import {
  DEFAULT_MAP_CENTER,
  OVERVIEW_MAP_ZOOM,
  SELECTED_MAP_ZOOM,
  TILE_ATTRIBUTION,
  TILE_LAYER_URL,
  TILE_MAX_ZOOM,
  createTrazaPinSvg,
  formatCoordinatePair,
  isValidCoordinatePair,
} from "./mapConfig.js";
import { useLeafletModules } from "./ParcelLocationPicker.jsx";
import "./maps.css";

function createPreviewPinIcon(L) {
  return L.divIcon({
    className: "traza-map-pin",
    html: createTrazaPinSvg(),
    iconSize: [32, 42],
    iconAnchor: [16, 40],
    popupAnchor: [0, -36],
  });
}

function normalizeMarkerItems(parcel, parcels) {
  let source = [];
  if (Array.isArray(parcels)) {
    source = parcels;
  } else if (parcel) {
    source = [parcel];
  }
  return source
    .map((item, idx) => ({
      key: item.parcelId ?? item.id ?? `parcel-${idx}`,
      parcelName: item.parcelName ?? item.name ?? "",
      producerName: item.producerName ?? "",
      latitude: Number(item.latitude),
      longitude: Number(item.longitude),
    }))
    .filter((item) => isValidCoordinatePair(item.latitude, item.longitude));
}

function PreviewFitViewport({ L, useMap, markers, coordsKey }) {
  const map = useMap();
  useEffect(() => {
    if (markers.length === 1) {
      map.setView(
        [markers[0].latitude, markers[0].longitude],
        SELECTED_MAP_ZOOM,
        { animate: false },
      );
    } else if (markers.length > 1) {
      const bounds = L.latLngBounds(
        markers.map((m) => [m.latitude, m.longitude]),
      );
      map.fitBounds(bounds, {
        padding: [32, 32],
        maxZoom: 15,
        animate: false,
      });
    }
  }, [L, map, markers, coordsKey]);
  return null;
}

function PreviewLeafletMap({
  modules,
  markers,
  onTileLoading,
  onTileLoad,
  onTileError,
}) {
  const { L, RL } = modules;
  const { MapContainer, TileLayer, Marker, Popup, useMap } = RL;
  const icon = useMemo(() => createPreviewPinIcon(L), [L]);
  const coordsKey = markers
    .map((m) => `${m.key}:${m.latitude},${m.longitude}`)
    .join("|");

  const center =
    markers.length > 0
      ? [markers[0].latitude, markers[0].longitude]
      : [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng];

  return (
    <MapContainer
      center={center}
      zoom={markers.length === 1 ? SELECTED_MAP_ZOOM : OVERVIEW_MAP_ZOOM}
      scrollWheelZoom={false}
      zoomAnimation={false}
      fadeAnimation={false}
      markerZoomAnimation={false}
      aria-label="Mapa de ubicación de parcelas"
    >
      <TileLayer
        url={TILE_LAYER_URL}
        attribution={TILE_ATTRIBUTION}
        maxZoom={TILE_MAX_ZOOM}
        eventHandlers={{
          loading: onTileLoading,
          load: onTileLoad,
          tileerror: onTileError,
        }}
      />
      <PreviewFitViewport
        L={L}
        useMap={useMap}
        markers={markers}
        coordsKey={coordsKey}
      />
      {markers.map((m) => (
        <Marker
          key={m.key}
          position={[m.latitude, m.longitude]}
          icon={icon}
          draggable={false}
        >
          <Popup>
            <span className="map-popup-title">
              {formatParcelName(m.parcelName) || "Parcela"}
            </span>
            {m.producerName && (
              <span className="map-popup-sub">
                {formatProducerName(m.producerName)}
              </span>
            )}
            <code>{formatCoordinatePair(m.latitude, m.longitude)}</code>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

export function ParcelMapPreview({
  parcel = null,
  parcels = null,
  title = "",
  variant = "preview",
  onClose = null,
  emptyMessage = "No hay parcelas con coordenadas válidas para mostrar.",
  mapClient = null,
}) {
  const { modules: dynamicModules, loadFailed } = useLeafletModules();
  const activeModules = mapClient ?? dynamicModules;
  const [tileState, setTileState] = useState("idle");

  const markers = useMemo(
    () => normalizeMarkerItems(parcel, parcels),
    [parcel, parcels],
  );

  const heading =
    title ||
    (markers.length === 1
      ? formatParcelName(markers[0].parcelName) || "Ubicación de parcela"
      : `Mapa general de parcelas (${markers.length})`);

  const subtitle =
    markers.length === 1
      ? [
          markers[0].producerName
            ? formatProducerName(markers[0].producerName)
            : "",
          formatCoordinatePair(markers[0].latitude, markers[0].longitude),
        ]
          .filter(Boolean)
          .join(" · ")
      : `${markers.length} parcela(s) autorizada(s) con ubicación registrada`;

  const frameClass =
    variant === "overview"
      ? "map-canvas-frame map-canvas-overview"
      : "map-canvas-frame map-canvas-preview";

  let previewCanvasContent;
  if (loadFailed) {
    previewCanvasContent = (
      <div className="map-placeholder" role="alert">
        No se pudo cargar el componente cartográfico.
      </div>
    );
  } else if (activeModules) {
    previewCanvasContent = (
      <PreviewLeafletMap
        modules={activeModules}
        markers={markers}
        onTileLoading={() => setTileState("loading")}
        onTileLoad={() =>
          setTileState((prev) => (prev === "error" ? "error" : "ready"))
        }
        onTileError={() => setTileState("error")}
      />
    );
  } else {
    previewCanvasContent = (
      <div className="map-placeholder" role="status">
        Cargando mapa…
      </div>
    );
  }

  return (
    <div
      className="map-preview-card"
      data-testid={
        variant === "overview" ? "parcel-overview-map" : "parcel-preview-map"
      }
    >
      <div className="map-preview-header">
        <div className="map-preview-meta">
          <strong>{heading}</strong>
          {markers.length > 0 && <span>{subtitle}</span>}
        </div>
        {onClose && (
          <button
            type="button"
            className="secondary parcel-location-trigger"
            onClick={onClose}
          >
            Cerrar mapa
          </button>
        )}
      </div>

      {markers.length === 0 ? (
        <p className="muted">{emptyMessage}</p>
      ) : (
        <div
          className={frameClass}
          role="region"
          aria-label={`Mapa de solo lectura: ${heading}`}
        >
          {previewCanvasContent}

          {tileState === "loading" && (
            <div className="map-overlay-notice" role="status">
              Cargando teselas…
            </div>
          )}
          {tileState === "error" && (
            <div className="map-overlay-notice is-error" role="status">
              Teselas de OpenStreetMap temporalmente no disponibles.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ParcelLocationSummary({
  parcelName = "",
  producerName = "",
  latitude,
  longitude,
  label = "Ubicación de parcela",
  buttonLabel = "Ver ubicación",
  compact = false,
  initiallyOpen = false,
  mapClient = null,
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const lat = Number(latitude);
  const lng = Number(longitude);

  if (!isValidCoordinatePair(lat, lng)) return null;

  const formattedCoords = formatCoordinatePair(lat, lng);
  const displayParcel = formatParcelName(parcelName);

  return (
    <div data-testid="parcel-location-summary">
      <div className="parcel-location-bar">
        <div className="parcel-location-info">
          <Icon name="map" size={15} />
          {!compact && displayParcel ? (
            <strong>{displayParcel}</strong>
          ) : (
            <span>{label}</span>
          )}
          <code>{formattedCoords}</code>
        </div>
        <button
          type="button"
          className="secondary parcel-location-trigger"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          <Icon name="map" size={14} />
          <span>{open ? "Ocultar ubicación" : buttonLabel}</span>
        </button>
      </div>
      {open && (
        <ParcelMapPreview
          parcel={{
            parcelName,
            producerName,
            latitude: lat,
            longitude: lng,
          }}
          onClose={() => setOpen(false)}
          mapClient={mapClient}
        />
      )}
    </div>
  );
}
