import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "@jest/globals";
import {
  DEFAULT_MAP_CENTER,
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
  resolveCenterTarget,
  roundCoordinate,
} from "../../web/maps/mapConfig.js";
import { ParcelLocationPicker } from "../../web/maps/ParcelLocationPicker.jsx";
import {
  ParcelLocationSummary,
  ParcelMapPreview,
} from "../../web/maps/ParcelMapPreview.jsx";
import { ReceiptForm } from "../../web/intake/ReceiptForm.jsx";
import { ReceiptList } from "../../web/intake/ReceiptList.jsx";
import { Lots } from "../../web/intake/Lots.jsx";
import { QualityLotList } from "../../web/quality/QualityLotList.jsx";
import { HarvestOriginLocation, ParcelRegistryView } from "../../web/main.jsx";
import { producersRepository } from "../../server/modules/producers/repository.js";
import { publicDto } from "../../server/modules/publication/domain.js";

function createFakeMapClient() {
  const events = {};
  const mapApi = {
    setView: () => {},
    fitBounds: () => {},
  };
  const L = {
    divIcon: (opts) => ({ ...opts }),
    latLngBounds: (pts) => ({ pts }),
  };
  const RL = {
    MapContainer: ({ children, ...props }) =>
      React.createElement(
        "div",
        {
          "data-testid": "fake-leaflet-map",
          "data-center": JSON.stringify(props.center),
          "data-zoom": String(props.zoom),
        },
        children,
      ),
    TileLayer: ({ url, attribution }) =>
      React.createElement("div", {
        "data-testid": "fake-tile-layer",
        "data-url": url,
        "data-attribution": attribution,
      }),
    Marker: ({ position, draggable, children }) =>
      React.createElement(
        "div",
        {
          "data-testid": "fake-marker",
          "data-position": JSON.stringify(position),
          "data-draggable": String(Boolean(draggable)),
        },
        children,
      ),
    Popup: ({ children }) =>
      React.createElement("div", { "data-testid": "fake-popup" }, children),
    useMap: () => mapApi,
    useMapEvents: (handlers) => {
      Object.assign(events, handlers);
      return mapApi;
    },
  };
  return { L, RL, events };
}

describe("web/maps: configuración, utilidades y privacidad", () => {
  it("mantiene el centro inicial en Ayacucho, proveedor OSM centralizado y validación estricta", async () => {
    expect(DEFAULT_MAP_CENTER).toEqual({ lat: -13.16, lng: -74.22 });
    expect(resolveCenterTarget(null)).toEqual({
      lat: -13.16,
      lng: -74.22,
      zoom: 12,
    });
    expect(resolveCenterTarget({ lat: -13.15, lng: -74.21 })).toEqual({
      lat: -13.15,
      lng: -74.21,
      zoom: 15,
    });
    expect(TILE_LAYER_URL).toBe(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    );
    expect(TILE_ATTRIBUTION).toContain("OpenStreetMap contributors");
    expect(createTrazaPinSvg()).toContain("<svg");

    expect(isValidCoordinatePair(-13.16, -74.22)).toBe(true);
    expect(isValidCoordinatePair(95, -74.22)).toBe(false);
    expect(isValidCoordinatePair(-13.16, 185)).toBe(false);
    expect(roundCoordinate(-13.1631419)).toBe(-13.163142);
    expect(formatCoordinate(-13.16)).toBe("-13.160000");
    expect(formatCoordinate("bad")).toBe("");
    expect(formatCoordinatePair(-13.16, -74.22)).toBe("-13.160000, -74.220000");
    expect(formatCoordinatePair(95, -74.22)).toBe("");

    expect(parseCoordinateInputs("", "")).toEqual({
      status: "empty",
      coords: null,
      error: "",
    });
    expect(parseCoordinateInputs("-13.16", "").status).toBe("incomplete");
    expect(parseCoordinateInputs("x", "-74").status).toBe("invalid");
    expect(parseCoordinateInputs("91", "-74").status).toBe("invalid");
    expect(parseCoordinateInputs("-13", "-181").status).toBe("invalid");
    expect(parseCoordinateInputs("-13.1631419", "-74.2235641")).toEqual({
      status: "valid",
      coords: { lat: -13.163142, lng: -74.223564 },
      error: "",
    });

    expect(describeGeolocationError({ code: 1 })).toContain("denegado");
    expect(describeGeolocationError({ code: 2 })).toContain("determinar");
    expect(describeGeolocationError({ code: 3 })).toContain("espera");
    expect(describeGeolocationError(null)).toContain("disponible");

    const pos = await requestBrowserPosition({
      getCurrentPosition: (ok) =>
        ok({ coords: { latitude: -13.1601119, longitude: -74.2202221 } }),
    });
    expect(pos).toEqual({ lat: -13.160112, lng: -74.220222 });

    await expect(
      requestBrowserPosition({
        getCurrentPosition: (_ok, err) => err({ code: 1 }),
      }),
    ).rejects.toThrow(/denegado/i);

    await expect(
      requestBrowserPosition({
        getCurrentPosition: (ok) =>
          ok({ coords: { latitude: 100, longitude: -74 } }),
      }),
    ).rejects.toThrow(/determinar/i);

    await expect(requestBrowserPosition(null)).rejects.toThrow(/disponible/i);

    const idx = buildParcelLocationIndex(
      [
        {
          id: "p-1",
          producerId: "pr-1",
          name: "Parcela Norte",
          latitude: -13.16,
          longitude: -74.22,
        },
        { id: "p-bad", name: "Inválida", latitude: 99, longitude: 0 },
      ],
      new Map([["pr-1", "Productor Uno"]]),
    );
    expect(idx.size).toBe(1);
    expect(idx.get("p-1")?.producerName).toBe("Productor Uno");
    expect(buildParcelLocationIndex(null).size).toBe(0);

    expect(
      publicDto.safeParse({
        lotCode: "VV-1",
        stages: [
          { stage: "harvest", date: "2026-01-01", description: "Cosecha" },
        ],
      }).success,
    ).toBe(true);

    expect(
      publicDto.safeParse({
        lotCode: "VV-1",
        latitude: -13.16,
        longitude: -74.22,
        stages: [
          { stage: "harvest", date: "2026-01-01", description: "Cosecha" },
        ],
      }).success,
    ).toBe(false);
  });
});

describe("web/maps: renderizado de ParcelLocationPicker, ParcelMapPreview e integraciones", () => {
  it("renderiza ParcelLocationPicker vacío (sin auto-selección) y con ubicación seleccionada", () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(ParcelLocationPicker, {
        value: null,
        onChange: () => {},
      }),
    );
    expect(emptyHtml).toContain("Seleccionar ubicación de la parcela");
    expect(emptyHtml).toContain("Sin ubicación seleccionada");
    expect(emptyHtml).toContain(
      "Haz clic sobre el mapa para seleccionar la ubicación de tu parcela.",
    );
    expect(emptyHtml).toContain("Usar mi ubicación");
    expect(emptyHtml).toContain("Centrar");
    expect(emptyHtml).toContain("Limpiar ubicación");
    expect(emptyHtml).toContain("Cargando mapa interactivo");

    const client = createFakeMapClient();
    const selectedHtml = renderToStaticMarkup(
      React.createElement(ParcelLocationPicker, {
        value: { lat: -13.163142, lng: -74.223564 },
        onChange: () => {},
        mapClient: client,
      }),
    );
    expect(selectedHtml).toContain("Ubicación seleccionada");
    expect(selectedHtml).toContain("-13.163142");
    expect(selectedHtml).toContain("-74.223564");
    expect(selectedHtml).toContain("fake-leaflet-map");
    expect(selectedHtml).toContain("fake-marker");
    expect(selectedHtml).toContain('data-draggable="true"');
    expect(selectedHtml).toContain(TILE_LAYER_URL);

    const unselectedMapHtml = renderToStaticMarkup(
      React.createElement(ParcelLocationPicker, {
        value: null,
        onChange: () => {},
        mapClient: client,
      }),
    );
    expect(unselectedMapHtml).toContain("fake-leaflet-map");
    expect(unselectedMapHtml).not.toContain("fake-marker");
  });

  it("renderiza ParcelMapPreview en modo individual, general y vacío, más ParcelLocationSummary", () => {
    const client = createFakeMapClient();
    const singleHtml = renderToStaticMarkup(
      React.createElement(ParcelMapPreview, {
        parcel: {
          id: "p-1",
          parcelName: "Parcela Hatun Pampa",
          producerName: "Productora Ana del Valle",
          latitude: -13.16,
          longitude: -74.22,
        },
        onClose: () => {},
        mapClient: client,
      }),
    );
    expect(singleHtml).toContain("Parcela Hatun Pampa");
    expect(singleHtml).toContain("-13.160000, -74.220000");
    expect(singleHtml).toContain("Cerrar mapa");
    expect(singleHtml).toContain('data-draggable="false"');

    const overviewHtml = renderToStaticMarkup(
      React.createElement(ParcelMapPreview, {
        parcels: [
          {
            id: "p-1",
            parcelName: "Parcela A",
            producerName: "Productor A",
            latitude: -13.16,
            longitude: -74.22,
          },
          {
            id: "p-2",
            parcelName: "Parcela B",
            producerName: "Productor B",
            latitude: -13.2,
            longitude: -74.25,
          },
        ],
        variant: "overview",
        mapClient: client,
      }),
    );
    expect(overviewHtml).toContain("Mapa general de parcelas (2)");
    expect(overviewHtml).toContain("Parcela A");
    expect(overviewHtml).toContain("Parcela B");

    const emptyPreviewHtml = renderToStaticMarkup(
      React.createElement(ParcelMapPreview, {
        parcels: [],
      }),
    );
    expect(emptyPreviewHtml).toContain("No hay parcelas con coordenadas");

    const loadingPreviewHtml = renderToStaticMarkup(
      React.createElement(ParcelMapPreview, {
        parcel: {
          id: "p-1",
          parcelName: "Parcela A",
          latitude: -13.16,
          longitude: -74.22,
        },
      }),
    );
    expect(loadingPreviewHtml).toContain("Cargando mapa");

    const summaryClosed = renderToStaticMarkup(
      React.createElement(ParcelLocationSummary, {
        parcelName: "Parcela Demo Norte",
        producerName: "Productora Ana",
        latitude: -13.16,
        longitude: -74.22,
      }),
    );
    expect(summaryClosed).toContain("-13.160000, -74.220000");
    expect(summaryClosed).toContain("Ver ubicación");

    const summaryOpen = renderToStaticMarkup(
      React.createElement(ParcelLocationSummary, {
        parcelName: "Parcela Demo Norte",
        producerName: "Productora Ana",
        latitude: -13.16,
        longitude: -74.22,
        compact: true,
        initiallyOpen: true,
        mapClient: client,
      }),
    );
    expect(summaryOpen).toContain("Ocultar ubicación");
    expect(summaryOpen).toContain("fake-leaflet-map");

    const summaryInvalid = renderToStaticMarkup(
      React.createElement(ParcelLocationSummary, {
        parcelName: "Sin coordenadas",
        latitude: undefined,
        longitude: undefined,
      }),
    );
    expect(summaryInvalid).toBe("");
  });

  it("muestra ubicación reutilizada en Acopio (ReceiptList, Lots) y Calidad (QualityLotList) solo con datos autorizados", () => {
    const parcelLocations = buildParcelLocationIndex([
      {
        parcelId: "parcel-1",
        parcelName: "Parcela Demo Norte",
        producerName: "Productora Ficticia Ana del Valle",
        latitude: -13.16,
        longitude: -74.22,
      },
    ]);
    const origin = {
      id: "prelot-1",
      harvestId: "harv-1",
      parcelId: "parcel-1",
      producerId: "prod-1",
      producerName: "Productora Ficticia Ana del Valle",
      parcelName: "Parcela Demo Norte",
      localHarvestDate: "2026-12-05",
      quantity: "120.500",
      unit: "kg",
      latitude: -13.16,
      longitude: -74.22,
    };

    const receiptFormHtml = renderToStaticMarkup(
      React.createElement(ReceiptForm, {
        origins: [origin],
        parcelLocations,
        initialPreLotId: "prelot-1",
        busy: false,
        onReceive: async () => true,
      }),
    );
    expect(receiptFormHtml).toContain("Pre-lote a recibir");
    expect(receiptFormHtml).toContain("Ubicación de origen");
    expect(receiptFormHtml).toContain("-13.160000, -74.220000");
    expect(receiptFormHtml).toContain("Ver ubicación");

    const client = createFakeMapClient();
    const sampleParcel = {
      id: "parcel-1",
      producerId: "prod-1",
      name: "Parcela Demo Norte",
      latitude: -13.16,
      longitude: -74.22,
    };
    const producerMap = new Map([
      ["prod-1", "Productora Ficticia Ana del Valle"],
    ]);
    const parcelMap = new Map([["parcel-1", sampleParcel]]);

    const registryHtml = renderToStaticMarkup(
      React.createElement(ParcelRegistryView, {
        parcels: [sampleParcel],
        filteredParcels: [sampleParcel],
        visibleParcels: [sampleParcel],
        producerMap,
        producers: [
          { id: "prod-1", name: "Productora Ficticia Ana del Valle" },
        ],
        overviewParcels: [
          {
            id: sampleParcel.id,
            parcelName: sampleParcel.name,
            producerName: "Productora Ficticia Ana del Valle",
            latitude: sampleParcel.latitude,
            longitude: sampleParcel.longitude,
          },
        ],
        showOverviewMap: true,
        onToggleOverviewMap: () => {},
        selectedParcelPreview: sampleParcel,
        onSelectParcelPreview: () => {},
        onClosePreview: () => {},
        query: "",
        onQueryChange: () => {},
        producerFilter: "",
        onProducerFilterChange: () => {},
        safePage: 1,
        totalPages: 2,
        onPageChange: () => {},
        mapClient: client,
      }),
    );
    expect(registryHtml).toContain("Ocultar mapa general");
    expect(registryHtml).toContain("Ver mapa");
    expect(registryHtml).toContain("-13.160000, -74.220000");

    const registryEmptyHtml = renderToStaticMarkup(
      React.createElement(ParcelRegistryView, {
        parcels: [sampleParcel],
        filteredParcels: [],
        visibleParcels: [],
        producerMap,
        producers: [],
        overviewParcels: [],
        showOverviewMap: false,
        onToggleOverviewMap: () => {},
        selectedParcelPreview: null,
        onSelectParcelPreview: () => {},
        onClosePreview: () => {},
        query: "sin-resultados",
        onQueryChange: () => {},
        producerFilter: "",
        onProducerFilterChange: () => {},
        safePage: 1,
        totalPages: 1,
        onPageChange: () => {},
      }),
    );
    expect(registryEmptyHtml).toContain("No se encontraron parcelas");

    const harvestLocHtml = renderToStaticMarkup(
      React.createElement(HarvestOriginLocation, {
        selectedParcelId: "parcel-1",
        parcelMap,
        producerMap,
        mapClient: client,
      }),
    );
    expect(harvestLocHtml).toContain("-13.160000, -74.220000");
    expect(harvestLocHtml).toContain("Ver ubicación");

    expect(
      renderToStaticMarkup(
        React.createElement(HarvestOriginLocation, {
          selectedParcelId: "",
          parcelMap,
          producerMap,
        }),
      ),
    ).toBe("");

    const receipt = {
      id: "rec-1",
      reference: "REC-GEO-01",
      preLotId: "prelot-1",
      status: "confirmed",
      grossKg: "120.500",
      tareKg: "0.000",
      netKg: "120.500",
      availableKg: "120.500",
      differenceKg: "0.000",
      evidence: "Ticket",
      capturedBy: "u-1",
      origin,
      events: [],
    };
    const receiptListHtml = renderToStaticMarkup(
      React.createElement(ReceiptList, {
        receipts: [receipt],
        parcelLocations,
        actions: ["intake:read"],
        user: { id: "u-2", role: "viewer" },
        busy: false,
        selected: [],
        onSelect: () => {},
        onCommand: () => {},
      }),
    );
    expect(receiptListHtml).toContain("-13.160000, -74.220000");
    expect(receiptListHtml).toContain("Ver ubicación");

    const lotsHtml = renderToStaticMarkup(
      React.createElement(Lots, {
        lots: [
          {
            id: "lot-1",
            parcelId: "parcel-1",
            totalKg: "120.500",
            localHarvestDate: "2026-12-05",
            contributions: [
              { id: "c-1", receiptId: "rec-1", amountKg: "120.500", origin },
            ],
            events: [],
          },
        ],
        receipts: [receipt],
        parcelLocations,
      }),
    );
    expect(lotsHtml).toContain("-13.160000, -74.220000");
    expect(lotsHtml).toContain("Ver ubicación");

    const qualityWithLoc = renderToStaticMarkup(
      React.createElement(QualityLotList, {
        lots: [
          {
            id: "lot-1",
            parcelId: "parcel-1",
            totalKg: "120.500",
            localHarvestDate: "2026-12-05",
            evaluationId: null,
            contributions: [{ origin }],
          },
        ],
        parcelLocations,
        actions: ["quality:read"],
        busy: false,
        pending: null,
        loadEvaluation: () => {},
        command: () => {},
      }),
    );
    expect(qualityWithLoc).toContain("-13.160000, -74.220000");
    expect(qualityWithLoc).toContain("Ver ubicación");

    const qualityWithoutLoc = renderToStaticMarkup(
      React.createElement(QualityLotList, {
        lots: [
          {
            id: "lot-1",
            parcelId: "parcel-1",
            totalKg: "120.500",
            localHarvestDate: "2026-12-05",
            evaluationId: null,
            contributions: [{ origin }],
          },
        ],
        parcelLocations: null,
        actions: ["quality:read"],
        busy: false,
        pending: null,
        loadEvaluation: () => {},
        command: () => {},
      }),
    );
    expect(qualityWithoutLoc).not.toContain("-13.160000, -74.220000");
  });

  it("producersRepository.intakeOrigins consulta latitude y longitude filtradas por organización", async () => {
    const repo = producersRepository();
    let capturedSql = "";
    let capturedArgs = [];
    const fakeTx = {
      async query(sql, args) {
        capturedSql = sql;
        capturedArgs = args;
        return {
          rows: [
            {
              parcelId: "p-1",
              producerId: "pr-1",
              producerName: "Productor Uno",
              parcelName: "Parcela Norte",
              latitude: -13.16,
              longitude: -74.22,
            },
          ],
        };
      },
    };
    const rows = await repo.intakeOrigins(fakeTx, { organizationId: "org-1" }, [
      "p-1",
    ]);
    expect(capturedSql).toContain("r.latitude,r.longitude");
    expect(capturedSql).toContain("r.organization_id=$2");
    expect(capturedArgs).toEqual([["p-1"], "org-1"]);
    expect(rows[0].latitude).toBe(-13.16);
    expect(rows[0].longitude).toBe(-74.22);
  });
});
