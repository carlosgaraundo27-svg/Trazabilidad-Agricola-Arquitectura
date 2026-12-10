export const DEFAULT_MAP_CENTER = Object.freeze({
  lat: -13.16,
  lng: -74.22,
});

export const DEFAULT_MAP_ZOOM = 12;
export const SELECTED_MAP_ZOOM = 15;
export const OVERVIEW_MAP_ZOOM = 7;
export const COORD_DECIMALS = 6;

// Proveedor cartográfico centralizado para facilitar sustitución futura.
// Nota: tile.openstreetmap.org opera bajo disponibilidad best-effort sin SLA.
export const TILE_LAYER_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = "&copy; OpenStreetMap contributors";
export const TILE_MAX_ZOOM = 19;

export function isValidCoordinatePair(latitude, longitude) {
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function roundCoordinate(value) {
  return Number(Number(value).toFixed(COORD_DECIMALS));
}

export function formatCoordinate(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  return value.toFixed(COORD_DECIMALS);
}

export function formatCoordinatePair(latitude, longitude) {
  if (!isValidCoordinatePair(latitude, longitude)) return "";
  return `${formatCoordinate(latitude)}, ${formatCoordinate(longitude)}`;
}

export function parseCoordinateInputs(latText, lngText) {
  const rawLat = String(latText ?? "").trim();
  const rawLng = String(lngText ?? "").trim();
  if (!rawLat && !rawLng) {
    return { status: "empty", coords: null, error: "" };
  }
  if (!rawLat || !rawLng) {
    return {
      status: "incomplete",
      coords: null,
      error: "Completa latitud y longitud o haz clic sobre el mapa.",
    };
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return {
      status: "invalid",
      coords: null,
      error: "Las coordenadas deben ser valores numéricos válidos.",
    };
  }
  if (lat < -90 || lat > 90) {
    return {
      status: "invalid",
      coords: null,
      error: "La latitud debe estar entre -90 y 90.",
    };
  }
  if (lng < -180 || lng > 180) {
    return {
      status: "invalid",
      coords: null,
      error: "La longitud debe estar entre -180 y 180.",
    };
  }
  return {
    status: "valid",
    coords: {
      lat: roundCoordinate(lat),
      lng: roundCoordinate(lng),
    },
    error: "",
  };
}

export function describeGeolocationError(error) {
  const code = error?.code;
  if (code === 1) {
    return "Permiso de ubicación denegado. Selecciona la ubicación haciendo clic sobre el mapa.";
  }
  if (code === 2) {
    return "No se pudo determinar tu ubicación actual. Selecciona el punto manualmente en el mapa.";
  }
  if (code === 3) {
    return "Tiempo de espera agotado al obtener tu ubicación. Intenta nuevamente o haz clic en el mapa.";
  }
  return "La geolocalización del navegador no está disponible. Selecciona la ubicación en el mapa.";
}

export function requestBrowserPosition(
  geolocation,
  options = { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
) {
  return new Promise((resolve, reject) => {
    if (!geolocation || typeof geolocation.getCurrentPosition !== "function") {
      reject(new Error(describeGeolocationError(null)));
      return;
    }
    geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position?.coords?.latitude);
        const lng = Number(position?.coords?.longitude);
        if (!isValidCoordinatePair(lat, lng)) {
          reject(new Error(describeGeolocationError({ code: 2 })));
          return;
        }
        resolve({
          lat: roundCoordinate(lat),
          lng: roundCoordinate(lng),
        });
      },
      (err) => {
        reject(new Error(describeGeolocationError(err)));
      },
      options,
    );
  });
}

export function buildParcelLocationIndex(items, producerNameById = null) {
  const index = new Map();
  if (!Array.isArray(items)) return index;
  for (const item of items) {
    if (!item) continue;
    const parcelId = item.parcelId ?? item.id;
    const latitude = Number(item.latitude);
    const longitude = Number(item.longitude);
    if (!parcelId || !isValidCoordinatePair(latitude, longitude)) continue;
    const producerName =
      item.producerName ??
      (producerNameById ? (producerNameById.get(item.producerId) ?? "") : "");
    index.set(parcelId, {
      parcelId,
      parcelName: item.parcelName ?? item.name ?? "",
      producerName,
      latitude,
      longitude,
    });
  }
  return index;
}

export function resolveCenterTarget(value) {
  if (isValidCoordinatePair(value?.lat, value?.lng)) {
    return {
      lat: value.lat,
      lng: value.lng,
      zoom: SELECTED_MAP_ZOOM,
    };
  }
  return {
    lat: DEFAULT_MAP_CENTER.lat,
    lng: DEFAULT_MAP_CENTER.lng,
    zoom: DEFAULT_MAP_ZOOM,
  };
}

export function createTrazaPinSvg() {
  return (
    '<svg class="traza-pin-svg" width="32" height="42" viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path d="M16 1.5C8.268 1.5 2 7.768 2 15.5C2 25.3 14.3 38.7 15.1 39.6C15.58 40.13 16.42 40.13 16.9 39.6C17.7 38.7 30 25.3 30 15.5C30 7.768 23.732 1.5 16 1.5Z" fill="#2D6A4F" stroke="#1B4332" stroke-width="2"/>' +
    '<circle cx="16" cy="15.5" r="5.5" fill="#D8F3DC" stroke="#1B4332" stroke-width="1.8"/>' +
    "</svg>"
  );
}
