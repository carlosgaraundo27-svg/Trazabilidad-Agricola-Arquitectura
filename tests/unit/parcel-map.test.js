import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  SELECTED_MAP_ZOOM,
  TILE_ATTRIBUTION,
  TILE_LAYER_URL,
  buildParcelLocationIndex,
  createTrazaPinSvg,
  describeGeolocationError,
  formatCoordinate,
  formatCoordinatePair,
  isValidCoordinatePair,
  parseCoordinateInputs,
  requestBrowserPosition,
  roundCoordinate,
} from "../../web/maps/mapConfig.js";
import { publicDto } from "../../server/modules/publication/domain.js";

test("mapConfig: centro inicial Ayacucho y proveedor HTTPS centralizado", () => {
  assert.deepEqual(DEFAULT_MAP_CENTER, { lat: -13.16, lng: -74.22 });
  assert.equal(DEFAULT_MAP_ZOOM, 12);
  assert.equal(SELECTED_MAP_ZOOM, 15);
  assert.equal(
    TILE_LAYER_URL,
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  );
  assert.match(TILE_ATTRIBUTION, /OpenStreetMap contributors/);
  assert.match(createTrazaPinSvg(), /^<svg[\s\S]*<\/svg>$/);
  assert.doesNotMatch(createTrazaPinSvg(), /https?:\/\/(?!www\.w3\.org)/);
});

test("mapConfig: validación, redondeo y formateo de coordenadas a 6 decimales", () => {
  assert.equal(isValidCoordinatePair(-13.16, -74.22), true);
  assert.equal(isValidCoordinatePair(90, 180), true);
  assert.equal(isValidCoordinatePair(-90, -180), true);
  assert.equal(isValidCoordinatePair(90.000001, 0), false);
  assert.equal(isValidCoordinatePair(0, -180.000001), false);
  assert.equal(isValidCoordinatePair(Number.NaN, -74.22), false);
  assert.equal(isValidCoordinatePair("-13.16", "-74.22"), false);

  assert.equal(roundCoordinate(-13.16314159), -13.163142);
  assert.equal(formatCoordinate(-13.16), "-13.160000");
  assert.equal(formatCoordinate(null), "");
  assert.equal(formatCoordinatePair(-13.16, -74.22), "-13.160000, -74.220000");
  assert.equal(formatCoordinatePair(95, -74.22), "");
});

test("mapConfig: parseCoordinateInputs valida vacío, incompleto, rango y formato", () => {
  assert.deepEqual(parseCoordinateInputs("", ""), {
    status: "empty",
    coords: null,
    error: "",
  });
  assert.equal(parseCoordinateInputs("-13.16", "").status, "incomplete");
  assert.equal(parseCoordinateInputs("abc", "-74.22").status, "invalid");
  assert.match(parseCoordinateInputs("91", "-74.22").error, /latitud/i);
  assert.match(parseCoordinateInputs("-13.16", "181").error, /longitud/i);

  const valid = parseCoordinateInputs("-13.1631419", "-74.2235641");
  assert.equal(valid.status, "valid");
  assert.deepEqual(valid.coords, { lat: -13.163142, lng: -74.223564 });
});

test("mapConfig: geolocalización usa solo getCurrentPosition y maneja rechazos", async () => {
  assert.match(describeGeolocationError({ code: 1 }), /denegado/i);
  assert.match(describeGeolocationError({ code: 2 }), /determinar/i);
  assert.match(describeGeolocationError({ code: 3 }), /espera/i);
  assert.match(describeGeolocationError(null), /disponible/i);

  let watchCalled = false;
  const acceptedGeo = {
    getCurrentPosition(ok) {
      ok({ coords: { latitude: -13.1601234, longitude: -74.2209876 } });
    },
    watchPosition() {
      watchCalled = true;
    },
  };
  const pos = await requestBrowserPosition(acceptedGeo);
  assert.deepEqual(pos, { lat: -13.160123, lng: -74.220988 });
  assert.equal(watchCalled, false);

  await assert.rejects(
    () =>
      requestBrowserPosition({
        getCurrentPosition(_ok, fail) {
          fail({ code: 1 });
        },
      }),
    /denegado/i,
  );
  await assert.rejects(
    () =>
      requestBrowserPosition({
        getCurrentPosition(ok) {
          ok({ coords: { latitude: 120, longitude: -74 } });
        },
      }),
    /determinar/i,
  );
  await assert.rejects(() => requestBrowserPosition(null), /disponible/i);
});

test("mapConfig: buildParcelLocationIndex enlaza parcelas y filtra coordenadas inválidas", () => {
  const producers = new Map([["prod-1", "Fundo Ayacucho"]]);
  const index = buildParcelLocationIndex(
    [
      {
        id: "parcel-1",
        producerId: "prod-1",
        name: "Parcela Alta",
        latitude: -13.16,
        longitude: -74.22,
      },
      {
        parcelId: "parcel-2",
        parcelName: "Parcela Baja",
        producerName: "Cooperativa Sur",
        latitude: -13.18,
        longitude: -74.2,
      },
      {
        id: "parcel-bad",
        name: "Sin coords",
        latitude: 120,
        longitude: -74.2,
      },
      null,
    ],
    producers,
  );

  assert.equal(index.size, 2);
  assert.deepEqual(index.get("parcel-1"), {
    parcelId: "parcel-1",
    parcelName: "Parcela Alta",
    producerName: "Fundo Ayacucho",
    latitude: -13.16,
    longitude: -74.22,
  });
  assert.deepEqual(index.get("parcel-2"), {
    parcelId: "parcel-2",
    parcelName: "Parcela Baja",
    producerName: "Cooperativa Sur",
    latitude: -13.18,
    longitude: -74.2,
  });
  assert.equal(buildParcelLocationIndex(null).size, 0);
});

test("privacidad QR: publicDto sigue rechazando latitude y longitude exactas", () => {
  const valid = publicDto.safeParse({
    lotCode: "VV-2026-001",
    stages: [
      {
        stage: "harvest",
        date: "2026-01-02",
        description: "Cosecha registrada",
      },
    ],
  });
  assert.equal(valid.success, true);

  const leaked = publicDto.safeParse({
    lotCode: "VV-2026-001",
    latitude: -13.16,
    longitude: -74.22,
    stages: [
      {
        stage: "harvest",
        date: "2026-01-02",
        description: "Cosecha registrada",
      },
    ],
  });
  assert.equal(leaked.success, false);
});
