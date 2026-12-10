import React, { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../components/Icons.jsx";
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  SELECTED_MAP_ZOOM,
  TILE_ATTRIBUTION,
  TILE_LAYER_URL,
  TILE_MAX_ZOOM,
  createTrazaPinSvg,
  formatCoordinate,
  formatCoordinatePair,
  isValidCoordinatePair,
  parseCoordinateInputs,
  requestBrowserPosition,
  resolveCenterTarget,
  roundCoordinate,
} from "./mapConfig.js";
import "./maps.css";

let cachedLeafletModules = null;

export function useLeafletModules() {
  const [modules, setModules] = useState(cachedLeafletModules);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || modules) return undefined;
    let active = true;
    Promise.all([
      import("leaflet"),
      import("react-leaflet"),
      import("leaflet/dist/leaflet.css"),
    ])
      .then(([leafletMod, reactLeafletMod]) => {
        const L = leafletMod.default ?? leafletMod;
        cachedLeafletModules = { L, RL: reactLeafletMod };
        if (active) setModules(cachedLeafletModules);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [modules]);

  return { modules, loadFailed };
}

function createPinIcon(L) {
  return L.divIcon({
    className: "traza-map-pin",
    html: createTrazaPinSvg(),
    iconSize: [32, 42],
    iconAnchor: [16, 40],
    popupAnchor: [0, -36],
  });
}

function PickerMapEventBridge({
  useMap,
  useMapEvents,
  disabled,
  viewTarget,
  onSelect,
}) {
  const map = useMap();

  useMapEvents({
    click(event) {
      if (disabled) return;
      const nextLat = roundCoordinate(event.latlng.lat);
      const nextLng = roundCoordinate(event.latlng.lng);
      onSelect({ lat: nextLat, lng: nextLng });
    },
  });

  useEffect(() => {
    if (!viewTarget) return;
    map.setView([viewTarget.lat, viewTarget.lng], viewTarget.zoom, {
      animate: false,
    });
  }, [map, viewTarget]);

  return null;
}

function PickerLeafletMap({
  modules,
  value,
  viewTarget,
  disabled,
  onSelect,
  onTileLoading,
  onTileLoad,
  onTileError,
}) {
  const { L, RL } = modules;
  const { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } = RL;
  const markerRef = useRef(null);
  const icon = useMemo(() => createPinIcon(L), [L]);

  const markerEvents = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (!marker || disabled) return;
        const pos = marker.getLatLng();
        onSelect({
          lat: roundCoordinate(pos.lat),
          lng: roundCoordinate(pos.lng),
        });
      },
    }),
    [disabled, onSelect],
  );

  const initialCenter = isValidCoordinatePair(value?.lat, value?.lng)
    ? [value.lat, value.lng]
    : [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng];

  return (
    <MapContainer
      center={initialCenter}
      zoom={
        isValidCoordinatePair(value?.lat, value?.lng)
          ? SELECTED_MAP_ZOOM
          : DEFAULT_MAP_ZOOM
      }
      scrollWheelZoom
      zoomAnimation={false}
      fadeAnimation={false}
      markerZoomAnimation={false}
      aria-label="Mapa interactivo para seleccionar la ubicación de la parcela"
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
      <PickerMapEventBridge
        useMap={useMap}
        useMapEvents={useMapEvents}
        disabled={disabled}
        viewTarget={viewTarget}
        onSelect={onSelect}
      />
      {isValidCoordinatePair(value?.lat, value?.lng) && (
        <Marker
          position={[value.lat, value.lng]}
          draggable={!disabled}
          icon={icon}
          ref={markerRef}
          eventHandlers={markerEvents}
        >
          <Popup>
            <span className="map-popup-title">Ubicación seleccionada</span>
            <code>{formatCoordinatePair(value.lat, value.lng)}</code>
            <span className="map-popup-sub">
              Arrastra el marcador o haz clic en otro punto para ajustar.
            </span>
          </Popup>
        </Marker>
      )}
    </MapContainer>
  );
}

export function ParcelLocationPicker({
  value,
  onChange,
  disabled = false,
  geolocation = null,
  mapClient = null,
}) {
  const { modules: dynamicModules, loadFailed } = useLeafletModules();
  const activeModules = mapClient ?? dynamicModules;
  const hasValidSelection = isValidCoordinatePair(value?.lat, value?.lng);

  const [latInput, setLatInput] = useState(() =>
    hasValidSelection ? formatCoordinate(value.lat) : "",
  );
  const [lngInput, setLngInput] = useState(() =>
    hasValidSelection ? formatCoordinate(value.lng) : "",
  );
  const [inputError, setInputError] = useState("");
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [tileState, setTileState] = useState("idle");
  const [viewTarget, setViewTarget] = useState(null);

  useEffect(() => {
    if (isValidCoordinatePair(value?.lat, value?.lng)) {
      setLatInput(formatCoordinate(value.lat));
      setLngInput(formatCoordinate(value.lng));
      setInputError("");
    } else if (value === null) {
      setLatInput("");
      setLngInput("");
      setInputError("");
    }
  }, [value]);

  function applyMapSelection(coords, recenter = false) {
    setGeoError("");
    setInputError("");
    setLatInput(formatCoordinate(coords.lat));
    setLngInput(formatCoordinate(coords.lng));
    onChange(coords);
    if (recenter) {
      setViewTarget({
        lat: coords.lat,
        lng: coords.lng,
        zoom: SELECTED_MAP_ZOOM,
        seq: Date.now(),
      });
    }
  }

  function handleCoordinateTextChange(nextLat, nextLng) {
    setLatInput(nextLat);
    setLngInput(nextLng);
    setGeoError("");
    const parsed = parseCoordinateInputs(nextLat, nextLng);
    if (parsed.status === "valid") {
      setInputError("");
      onChange(parsed.coords);
      setViewTarget({
        lat: parsed.coords.lat,
        lng: parsed.coords.lng,
        zoom: SELECTED_MAP_ZOOM,
        seq: Date.now(),
      });
      return;
    }
    setInputError(parsed.error);
    onChange(null);
  }

  function handleCenter() {
    setViewTarget({ ...resolveCenterTarget(value), seq: Date.now() });
  }

  function handleClear() {
    setLatInput("");
    setLngInput("");
    setInputError("");
    setGeoError("");
    onChange(null);
  }

  async function handleGeolocate() {
    if (disabled || geoBusy) return;
    setGeoBusy(true);
    setGeoError("");
    try {
      const geoApi =
        geolocation ??
        (typeof navigator !== "undefined" ? navigator.geolocation : null);
      const coords = await requestBrowserPosition(geoApi);
      applyMapSelection(coords, true);
    } catch (error) {
      setGeoError(error.message);
    } finally {
      setGeoBusy(false);
    }
  }

  let mapCanvasContent;
  if (loadFailed) {
    mapCanvasContent = (
      <div className="map-placeholder" role="alert">
        No se pudo inicializar el componente del mapa. Puedes ingresar las
        coordenadas manualmente o recargar la página.
      </div>
    );
  } else if (activeModules) {
    mapCanvasContent = (
      <PickerLeafletMap
        modules={activeModules}
        value={value}
        viewTarget={viewTarget}
        disabled={disabled}
        onSelect={(coords) => applyMapSelection(coords, false)}
        onTileLoading={() => setTileState("loading")}
        onTileLoad={() =>
          setTileState((prev) => (prev === "error" ? "error" : "ready"))
        }
        onTileError={() => setTileState("error")}
      />
    );
  } else {
    mapCanvasContent = (
      <div className="map-placeholder" role="status">
        Cargando mapa interactivo…
      </div>
    );
  }

  return (
    <div
      className="map-picker-section"
      data-testid="parcel-location-picker"
      role="group"
      aria-labelledby="parcel-map-heading"
    >
      <div className="map-picker-head">
        <h3 id="parcel-map-heading" className="map-picker-title">
          <Icon name="map" size={18} />
          <span>Seleccionar ubicación de la parcela</span>
        </h3>
        <span
          className={`map-status-badge ${hasValidSelection ? "is-selected" : "is-empty"}`}
          data-testid="parcel-location-status"
        >
          {hasValidSelection
            ? "Ubicación seleccionada"
            : "Sin ubicación seleccionada"}
        </span>
      </div>

      <p className="map-help-text">
        Haz clic sobre el mapa para seleccionar la ubicación de tu parcela.
      </p>

      <div className="map-toolbar">
        <button
          type="button"
          className="secondary"
          disabled={disabled || geoBusy}
          onClick={handleGeolocate}
        >
          <Icon name="map" size={15} />
          <span>{geoBusy ? "Obteniendo ubicación…" : "Usar mi ubicación"}</span>
        </button>
        <button
          type="button"
          className="secondary"
          disabled={disabled}
          onClick={handleCenter}
        >
          <Icon name="refresh" size={15} />
          <span>Centrar</span>
        </button>
        <button
          type="button"
          className="secondary"
          disabled={disabled || (!hasValidSelection && !latInput && !lngInput)}
          onClick={handleClear}
        >
          <span>Limpiar ubicación</span>
        </button>
      </div>

      <div
        className="map-canvas-frame map-canvas-interactive"
        data-testid="parcel-map-canvas"
        role="region"
        aria-label="Mapa interactivo de selección de parcela"
      >
        {mapCanvasContent}

        {tileState === "loading" && (
          <div className="map-overlay-notice" role="status">
            Cargando teselas del mapa…
          </div>
        )}
        {tileState === "error" && (
          <div
            className="map-overlay-notice is-error"
            role="status"
            data-testid="map-tile-error"
          >
            Mapa base temporalmente no disponible (OpenStreetMap). La selección
            sobre el mapa sigue operativa.
          </div>
        )}
      </div>

      <div className="map-coords-readout" data-testid="selected-coords-readout">
        <span>Coordenadas seleccionadas:</span>
        {hasValidSelection ? (
          <code>
            Lat {formatCoordinate(value.lat)} · Lon{" "}
            {formatCoordinate(value.lng)}
          </code>
        ) : (
          <span className="muted">Ninguna ubicación seleccionada aún</span>
        )}
      </div>

      <div className="coordinates map-manual-inputs">
        <div className="field-group">
          <label htmlFor="parcel-latitude">
            <span>Latitud</span>
            <input
              id="parcel-latitude"
              name="latitude"
              type="number"
              min="-90"
              max="90"
              step="any"
              value={latInput}
              disabled={disabled}
              onChange={(e) =>
                handleCoordinateTextChange(e.target.value, lngInput)
              }
              required
            />
          </label>
        </div>
        <div className="field-group">
          <label htmlFor="parcel-longitude">
            <span>Longitud</span>
            <input
              id="parcel-longitude"
              name="longitude"
              type="number"
              min="-180"
              max="180"
              step="any"
              value={lngInput}
              disabled={disabled}
              onChange={(e) =>
                handleCoordinateTextChange(latInput, e.target.value)
              }
              required
            />
          </label>
        </div>
      </div>

      {inputError && (
        <p className="map-inline-alert" role="alert">
          {inputError}
        </p>
      )}
      {geoError && (
        <p className="map-inline-alert" role="alert">
          {geoError}
        </p>
      )}

      <p className="map-provider-note">
        Cartografía base: OpenStreetMap (&copy; OpenStreetMap contributors ·
        disponibilidad best-effort sin SLA).
      </p>
    </div>
  );
}
