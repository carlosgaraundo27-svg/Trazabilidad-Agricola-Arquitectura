import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "@jest/globals";
import { BrandLeafIcon, Icon } from "../../web/components/Icons.jsx";
import { FilterBar } from "../../web/components/FilterBar.jsx";
import { Dashboard, DashboardView } from "../../web/components/Dashboard.jsx";
import { Workspace } from "../../web/Workspace.jsx";
import { Admin, App, Field, Harvest, Login, Select } from "../../web/main.jsx";
import { ReceiptForm } from "../../web/intake/ReceiptForm.jsx";
import { ReceiptList } from "../../web/intake/ReceiptList.jsx";
import { Lots } from "../../web/intake/Lots.jsx";
import { Intake } from "../../web/intake/Intake.jsx";
import {
  MetadataFields,
  TextField,
  TimeField,
  blankMetadata,
} from "../../web/measurements/ObservationFields.jsx";
import { QualityLotList } from "../../web/quality/QualityLotList.jsx";
import { CaptureForm } from "../../web/quality/CaptureForm.jsx";
import { DryDiscardFields } from "../../web/quality/DryDiscardFields.jsx";
import { Quality } from "../../web/quality/Quality.jsx";
import { PublicPage } from "../../web/publication/PublicPage.jsx";
import {
  PublicationAdmin,
  PublicationDetailView,
  PublicationListView,
} from "../../web/publication/PublicationAdmin.jsx";
import {
  AdmissionForm,
  InventoryDetail,
  Quantities,
} from "../../web/logistics/InventoryPanel.jsx";
import {
  Logistics,
  LogisticsDataView,
} from "../../web/logistics/Logistics.jsx";
import { ReportFilters } from "../../web/reports/ReportFilters.jsx";
import { ReportTable } from "../../web/reports/ReportTable.jsx";
import { ShipmentReport } from "../../web/reports/ShipmentReport.jsx";

const SAMPLE_CENTER = {
  id: "center-norte",
  name: "Acopio Ficticio Norte",
  actions: [
    "intake:read",
    "intake:receive",
    "intake:review",
    "intake:confirm",
    "lot:consolidate",
    "quality:read",
    "quality:create",
    "quality:close",
    "inventory:read",
    "inventory:admit",
    "shipment:read",
    "shipment:dispatch",
    "publication:read",
    "publication:publish",
  ],
};

describe("web/components: Icons, FilterBar, Dashboard y Workspace", () => {
  it("renderiza BrandLeafIcon y todos los iconos SVG autorizados (más fallback null)", () => {
    const brand = renderToStaticMarkup(
      React.createElement(BrandLeafIcon, { size: 32, className: "brand" }),
    );
    expect(brand).toContain("<svg");
    expect(brand).toContain('width="32"');

    const iconNames = [
      "home",
      "sprout",
      "box",
      "clipboard",
      "truck",
      "qr",
      "chart",
      "shield",
      "search",
      "mail",
      "lock",
      "eye",
      "eye-off",
      "logout",
      "user",
      "check",
      "map",
      "handshake",
      "refresh",
    ];
    for (const name of iconNames) {
      const html = renderToStaticMarkup(React.createElement(Icon, { name }));
      expect(html).toContain("<svg");
    }
    expect(
      renderToStaticMarkup(React.createElement(Icon, { name: "unknown" })),
    ).toBe("");
  });

  it("renderiza FilterBar con filtros activos, pills de estado y botón limpiar", () => {
    const html = renderToStaticMarkup(
      React.createElement(FilterBar, {
        searchId: "f-search",
        query: "Norte",
        onQueryChange: () => {},
        statusId: "f-status",
        statusValue: "confirmed",
        onStatusChange: () => {},
        statusOptions: [
          {
            value: "confirmed",
            label: "Confirmada",
            tone: "success",
            count: 2,
          },
          { value: "weighed", label: "Pesada", tone: "info", count: 1 },
        ],
        totalCount: 3,
        filteredCount: 2,
        itemLabel: "recepciones",
      }),
    );
    expect(html).toContain("Mostrando");
    expect(html).toContain("Limpiar filtros");
    expect(html).toContain("Confirmada");

    const plain = renderToStaticMarkup(
      React.createElement(FilterBar, {
        searchId: "f-plain",
        query: "",
        onQueryChange: () => {},
        statusValue: "",
        onStatusChange: () => {},
        totalCount: 0,
        filteredCount: 0,
      }),
    );
    expect(plain).not.toContain("Limpiar filtros");
  });

  it("renderiza Dashboard y Workspace para distintos roles", () => {
    const dash = renderToStaticMarkup(
      React.createElement(Dashboard, {
        user: { id: "u-admin", role: "admin" },
        centers: [SAMPLE_CENTER],
        views: [
          {
            id: "dashboard",
            label: "Inicio",
            icon: "home",
            description: "Resumen",
          },
          {
            id: "intake",
            label: "Acopio",
            icon: "box",
            description: "Recepción",
          },
        ],
        onNavigate: () => {},
      }),
    );
    expect(dash).toContain("Resumen de trazabilidad");
    expect(dash).toContain("Centro de Acopio Norte");
    expect(dash).toContain("Accesos rápidos autorizados");

    const dashLoaded = renderToStaticMarkup(
      React.createElement(DashboardView, {
        roleLabel: "Administrador",
        centers: [SAMPLE_CENTER],
        moduleViews: [
          {
            id: "intake",
            label: "Acopio",
            icon: "box",
            description: "Recepción",
          },
          {
            id: "quality",
            label: "Calidad",
            icon: "clipboard",
            description: "Mediciones",
          },
        ],
        metrics: {
          producers: 4,
          parcels: 8,
          preLots: 3,
          receipts: 5,
          receiptBreakdown: { confirmed: 3, weighed: 1, pending_review: 1 },
          lots: 2,
          qualityLots: 4,
          qualityBreakdown: {
            accepted: 2,
            observed: 1,
            rejected: 0,
            draft: 1,
            pending: 0,
          },
          inventoryEntries: 2,
          inventoryBreakdown: { released: 1, quarantine: 1 },
          shipments: 3,
          shipmentBreakdown: {
            draft: 1,
            reserved: 0,
            in_transit: 1,
            delivered: 1,
            cancelled: 0,
          },
          publications: 1,
          publicationBreakdown: { published: 1, unpublished: 1, withdrawn: 0 },
        },
        loading: false,
        error: "Aviso parcial",
        onReload: () => {},
        onNavigate: () => {},
      }),
    );
    expect(dashLoaded).toContain("Productores registrados");
    expect(dashLoaded).toContain("Distribución de evaluaciones de calidad");
    expect(dashLoaded).toContain("Aviso parcial");

    const dashEmpty = renderToStaticMarkup(
      React.createElement(DashboardView, {
        roleLabel: "Operador de centro",
        centers: [],
        moduleViews: [],
        metrics: null,
        loading: false,
        error: "",
        onReload: () => {},
      }),
    );
    expect(dashEmpty).toContain("No existen indicadores numéricos");

    expect(
      renderToStaticMarkup(
        React.createElement(Field, {
          label: "Correo",
          hint: "Usa cuenta autorizada",
          name: "email",
        }),
      ),
    ).toContain("Usa cuenta autorizada");

    expect(
      renderToStaticMarkup(
        React.createElement(
          Select,
          { label: "Parcela", hint: "Obligatorio", name: "parcelId" },
          React.createElement("option", { value: "p1" }, "Parcela A"),
        ),
      ),
    ).toContain("Parcela A");

    const loginHtml = renderToStaticMarkup(
      React.createElement(Login, { onLogin: () => {} }),
    );
    expect(loginHtml).toContain("La trazabilidad empieza");
    expect(loginHtml).toContain("Acceso a la plataforma");

    const adminHtml = renderToStaticMarkup(React.createElement(Admin));
    expect(adminHtml).toContain("Productores");

    const harvestHtml = renderToStaticMarkup(React.createElement(Harvest));
    expect(harvestHtml).toContain("cosecha");

    const appHtml = renderToStaticMarkup(React.createElement(App));
    expect(appHtml).toContain("Verificando sesión");
    expect(appHtml).toContain("TRAZA");

    const wsAdmin = renderToStaticMarkup(
      React.createElement(Workspace, {
        user: { id: "u-admin", role: "admin" },
        origin: React.createElement("div", null, "Panel Origen"),
        onCentersLoaded: () => {},
      }),
    );
    expect(wsAdmin).toContain("Productores y parcelas");
    expect(wsAdmin).toContain("Panel Origen");

    const wsCollector = renderToStaticMarkup(
      React.createElement(Workspace, {
        user: { id: "u-col", role: "collector" },
        origin: React.createElement("div", null, "Panel Cosecha"),
      }),
    );
    expect(wsCollector).toContain("Cosecha y pre-lotes");
  });
});

describe("web/intake, measurements, quality, publication, logistics y reports", () => {
  it("renderiza ReceiptForm (con span explícito en label), ReceiptList, Lots e Intake", () => {
    const origin = {
      id: "prelot-1",
      harvestId: "harv-1",
      producerName: "Productora Ficticia Ana del Valle",
      parcelName: "Parcela Demo Norte",
      localHarvestDate: "2026-12-05",
      quantity: "120.500",
      unit: "kg",
    };

    const formHtml = renderToStaticMarkup(
      React.createElement(ReceiptForm, {
        origins: [origin],
        busy: false,
        onReceive: async () => true,
      }),
    );
    expect(formHtml).toContain("<span>Referencia de recepción</span>");
    expect(formHtml).toContain("Parcela Los Laureles - Sector A");

    const emptyFormHtml = renderToStaticMarkup(
      React.createElement(ReceiptForm, {
        origins: [],
        busy: true,
        onReceive: async () => false,
      }),
    );
    expect(emptyFormHtml).toContain("No hay pre-lotes pendientes");

    const receipt = {
      id: "rec-1",
      reference: "REC-2026-001",
      preLotId: "prelot-1",
      status: "confirmed",
      grossKg: "125.000",
      tareKg: "4.500",
      netKg: "120.500",
      availableKg: "120.500",
      differenceKg: "0.000",
      evidence: "Ticket 001",
      recordedBy: "u-other",
      receivedAt: "2026-12-06T12:00:00.000Z",
      origin,
      reviews: [],
      events: [
        {
          id: "ev-rec-1",
          kind: "received",
          occurredAt: "2026-12-06T12:00:00.000Z",
        },
      ],
    };
    const pendingReceipt = {
      ...receipt,
      id: "rec-2",
      reference: "REC-2026-002",
      status: "pending_review",
      differenceKg: "-5.000",
    };
    const weighedReceipt = {
      ...receipt,
      id: "rec-3",
      reference: "REC-2026-003",
      status: "weighed",
    };

    const listHtml = renderToStaticMarkup(
      React.createElement(ReceiptList, {
        receipts: [receipt, pendingReceipt, weighedReceipt],
        actions: SAMPLE_CENTER.actions,
        user: { id: "u-reviewer", role: "viewer" },
        busy: false,
        selected: ["rec-1"],
        onSelect: () => {},
        onCommand: () => {},
      }),
    );
    expect(listHtml).toContain("REC-2026-001");
    expect(listHtml).toContain("Pendiente de revisión");

    const lotsHtml = renderToStaticMarkup(
      React.createElement(Lots, {
        lots: [
          {
            id: "lot-1",
            totalKg: "120.500",
            localHarvestDate: "2026-12-05",
            createdAt: "2026-12-06T12:00:00.000Z",
            contributions: [
              {
                id: "contrib-1",
                receiptId: "rec-1",
                allocatedKg: "120.500",
                origin,
              },
            ],
            events: [
              {
                id: "ev-lot-1",
                occurredAt: "2026-12-06T12:00:00.000Z",
                summary: "Consolidación confirmada",
              },
            ],
          },
        ],
        receipts: [receipt],
      }),
    );
    expect(lotsHtml).toContain("lot-1");
    expect(lotsHtml).toContain("120.500");

    const emptyLotsHtml = renderToStaticMarkup(
      React.createElement(Lots, { lots: [], receipts: [] }),
    );
    expect(emptyLotsHtml).toContain("No hay lotes consolidados");

    const intakeHtml = renderToStaticMarkup(
      React.createElement(Intake, {
        user: { id: "u-1", role: "viewer" },
        centers: [SAMPLE_CENTER],
      }),
    );
    expect(intakeHtml).toContain("Centro de Acopio Norte");
  });

  it("renderiza ObservationFields, QualityLotList, CaptureForm, DryDiscardFields y Quality", () => {
    const metaHtml = renderToStaticMarkup(
      React.createElement(MetadataFields, {
        value: {
          ...blankMetadata(),
          measuredAt: "2026-12-06T15:30:00.000Z",
          observedBy: "Inspector 1",
        },
        onChange: () => {},
      }),
    );
    expect(metaHtml).toContain("2026-12-06T10:30:00.000");
    expect(metaHtml).toContain("Inspector 1");

    const tfHtml = renderToStaticMarkup(
      React.createElement(TextField, {
        label: "Campo",
        value: null,
        onChange: () => {},
      }),
    );
    expect(tfHtml).toContain("Campo");

    const timeHtml = renderToStaticMarkup(
      React.createElement(TimeField, {
        label: "Hora",
        value: "",
        onChange: () => {},
      }),
    );
    expect(timeHtml).toContain("hora de Lima");

    const qLots = [
      {
        id: "ql-1",
        totalKg: "100.000",
        localHarvestDate: "2026-12-05",
        evaluationId: "ev-1",
        evaluationState: "closed",
        qualityResult: "accepted",
        contributions: [
          {
            origin: {
              producerName: "Productora Ficticia Ana del Valle",
              parcelName: "Parcela Demo Norte",
            },
          },
        ],
      },
      {
        id: "ql-2",
        totalKg: "80.000",
        localHarvestDate: "2026-12-05",
        evaluationId: "ev-2",
        evaluationState: "draft",
        contributions: [],
      },
      {
        id: "ql-3",
        totalKg: "50.000",
        localHarvestDate: "2026-12-05",
        evaluationId: null,
        contributions: [],
      },
    ];
    const qListHtml = renderToStaticMarkup(
      React.createElement(QualityLotList, {
        lots: qLots,
        actions: SAMPLE_CENTER.actions,
        busy: false,
        pending: null,
        loadEvaluation: () => {},
        command: () => {},
      }),
    );
    expect(qListHtml).toContain("Aprobado");
    expect(qListHtml).toContain("Borrador");
    expect(qListHtml).toContain("Sin evaluación");

    const captureFull = renderToStaticMarkup(
      React.createElement(CaptureForm, {
        evaluation: {
          capture: {
            sample: {
              reference: "M-01",
              sampledAt: "2026-12-06T15:00:00.000Z",
              sampledBy: "Ana",
              provenance: "Caja 1",
            },
            weights: [],
            dryMatter: { ...blankMetadata(), value: "23.5", unit: "%" },
            discard: {
              ...blankMetadata(),
              inspectedCount: 100,
              discardedCount: 0,
              unit: "frutos",
            },
            temperatures: [],
          },
        },
        lot: { id: "ql-1", contributions: [] },
        editable: true,
        busy: false,
        onSave: () => {},
        onDirty: () => {},
      }),
    );
    expect(captureFull).toContain("M-01");
    expect(captureFull).toContain("23.5");

    const captureEmpty = renderToStaticMarkup(
      React.createElement(DryDiscardFields, {
        capture: { dryMatter: null, discard: null },
        change: () => {},
        scalar: () => {},
        removeSection: () => {},
      }),
    );
    expect(captureEmpty).toContain("Añadir materia seca");
    expect(captureEmpty).toContain("Añadir conteos");

    const qHtml = renderToStaticMarkup(
      React.createElement(Quality, { centers: [SAMPLE_CENTER] }),
    );
    expect(qHtml).toContain("Centro de Acopio Norte");
  });

  it("renderiza PublicPage, PublicationAdmin, InventoryPanel, Logistics y Reports", () => {
    expect(
      renderToStaticMarkup(React.createElement(PublicPage, { id: "pub-123" })),
    ).toContain("Consultando publicación vigente");

    const pubAdmin = renderToStaticMarkup(
      React.createElement(PublicationAdmin, { centers: [SAMPLE_CENTER] }),
    );
    expect(pubAdmin).toContain("Publicación de trazabilidad");
    expect(pubAdmin).toContain("Página 1");

    const pubList = renderToStaticMarkup(
      React.createElement(PublicationListView, {
        lots: [
          { id: "lot-p1", lotCode: "VV-001", state: "published" },
          { id: "lot-p2", lotCode: null, state: "custom" },
        ],
        loadingList: false,
        error: "",
        busy: false,
        pending: null,
        query: "",
        onQueryChange: () => {},
        statusFilter: "",
        onStatusChange: () => {},
        statusOptions: [
          { value: "published", label: "Publicado", tone: "success", count: 1 },
        ],
        filteredLots: [
          { id: "lot-p1", lotCode: "VV-001", state: "published" },
          { id: "lot-p2", lotCode: null, state: "custom" },
        ],
        pagination: {
          page: 1,
          blocked: false,
          canPrev: false,
          canNext: false,
          prevOffset: 0,
          nextOffset: 100,
        },
        onRefresh: () => {},
        onSelectLot: () => {},
        onChangeOffset: () => {},
      }),
    );
    expect(pubList).toContain("VV-001");
    expect(pubList).toContain("Administrar lot-p1");

    const pubEmpty = renderToStaticMarkup(
      React.createElement(PublicationListView, {
        lots: [],
        loadingList: false,
        error: "",
        busy: false,
        pending: null,
        query: "",
        onQueryChange: () => {},
        statusFilter: "",
        onStatusChange: () => {},
        statusOptions: [],
        filteredLots: [],
        pagination: {
          page: 1,
          blocked: false,
          canPrev: false,
          canNext: false,
          prevOffset: 0,
          nextOffset: 100,
        },
        onRefresh: () => {},
        onSelectLot: () => {},
        onChangeOffset: () => {},
      }),
    );
    expect(pubEmpty).toContain("No hay lotes en esta página.");

    const pubDetail = renderToStaticMarkup(
      React.createElement(PublicationDetailView, {
        item: {
          lotId: "lot-p1",
          state: "unpublished",
          lotCode: "VV-001",
          draft: { lotCode: "VV-001", stages: [] },
          history: [
            {
              version: 1,
              state: "unpublished",
              occurredAt: "2026-12-06T12:00:00.000Z",
              actorEmail: "pub@traza.test",
            },
          ],
        },
        actions: SAMPLE_CENTER.actions,
        busy: false,
        pending: null,
        onBack: () => {},
        onCommand: () => {},
        onReloadCurrent: () => {},
      }),
    );
    expect(pubDetail).toContain("Lote lot-p1");
    expect(pubDetail).toContain("Consultar versión actual");

    const invDetail = renderToStaticMarkup(
      React.createElement(InventoryDetail, {
        item: {
          id: "se-1",
          lotId: "lot-1",
          version: 1,
          disposition: "quarantine",
          admittedKg: "100.000",
          onHandKg: "100.000",
          reservedKg: "0.000",
          unreservedKg: "100.000",
          inTransitKg: "0.000",
          deliveredKg: "0.000",
          reference: "ADM-01",
          evidenceRef: "EV-01",
          releaseReason: "Aprobado calidad",
          qualitySummary: {
            evaluationState: "closed",
            qualityResult: "accepted",
          },
          contributions: [
            {
              receiptId: "rec-1",
              amountKg: "100.000",
              origin: {
                producerName: "Productora Ficticia Ana del Valle",
                parcelName: "Parcela Demo Norte",
              },
            },
          ],
        },
        actions: ["inventory:release", "shipment:create"],
        busy: false,
        onCommand: () => {},
        onHistory: () => {},
      }),
    );
    expect(invDetail).toContain("En cuarentena");
    expect(invDetail).toContain("Liberar para logística");
    expect(invDetail).toContain("Preparar despacho completo");

    const invReleased = renderToStaticMarkup(
      React.createElement(InventoryDetail, {
        item: {
          id: "se-2",
          lotId: "lot-2",
          version: 2,
          disposition: "released",
          admittedKg: "50.000",
          onHandKg: "50.000",
          reservedKg: "0.000",
          unreservedKg: "50.000",
          inTransitKg: "0.000",
          deliveredKg: "0.000",
          qualitySummary: null,
          contributions: [],
        },
        actions: [],
        busy: false,
        onCommand: () => {},
        onHistory: () => {},
      }),
    );
    expect(invReleased).toContain("Liberado para logística");
    expect(invReleased).toContain("Sin evaluación cerrada aprobada");

    const logDataHtml = renderToStaticMarkup(
      React.createElement(LogisticsDataView, {
        centerId: SAMPLE_CENTER.id,
        data: { lots: [], entries: [], shipments: [] },
        actions: SAMPLE_CENTER.actions,
        disabled: false,
        entries: [
          {
            id: "se-1",
            lotId: "lot-1",
            disposition: "released",
            onHandKg: "100.000",
            reservedKg: "20.000",
          },
          {
            id: "se-2",
            lotId: "lot-2",
            disposition: "other",
            onHandKg: "10.000",
            reservedKg: "0.000",
          },
        ],
        filteredEntries: [
          {
            id: "se-1",
            lotId: "lot-1",
            disposition: "released",
            onHandKg: "100.000",
            reservedKg: "20.000",
          },
          {
            id: "se-2",
            lotId: "lot-2",
            disposition: "other",
            onHandKg: "10.000",
            reservedKg: "0.000",
          },
        ],
        entryQuery: "",
        setEntryQuery: () => {},
        entryDisp: "",
        setEntryDisp: () => {},
        entryStatusOptions: [
          { value: "released", label: "Liberado", tone: "success", count: 1 },
        ],
        shipments: [
          {
            id: "sh-1",
            lotId: "lot-1",
            state: "delivered",
            quantityKg: "80.000",
          },
        ],
        filteredShipments: [
          {
            id: "sh-1",
            lotId: "lot-1",
            state: "delivered",
            quantityKg: "80.000",
          },
        ],
        shipQuery: "",
        setShipQuery: () => {},
        shipState: "",
        setShipState: () => {},
        shipStatusOptions: [
          { value: "delivered", label: "Entregado", tone: "success", count: 1 },
        ],
        offset: 0,
        onCommand: async () => true,
        onLoad: () => {},
        onChangePage: () => {},
      }),
    );
    expect(logDataHtml).toContain("Existencias en el centro");
    expect(logDataHtml).toContain("Despachos del centro");
    expect(logDataHtml).toContain("Consultar despacho");

    const logEmptyHtml = renderToStaticMarkup(
      React.createElement(LogisticsDataView, {
        centerId: SAMPLE_CENTER.id,
        data: { lots: [], entries: [], shipments: [] },
        actions: ["inventory:read", "shipment:read"],
        disabled: false,
        entries: [],
        filteredEntries: [],
        entryQuery: "",
        setEntryQuery: () => {},
        entryDisp: "",
        setEntryDisp: () => {},
        entryStatusOptions: [],
        shipments: [],
        filteredShipments: [],
        shipQuery: "",
        setShipQuery: () => {},
        shipState: "",
        setShipState: () => {},
        shipStatusOptions: [],
        offset: 0,
        onCommand: async () => true,
        onLoad: () => {},
        onChangePage: () => {},
      }),
    );
    expect(logEmptyHtml).toContain("No hay entradas de inventario");
    expect(logEmptyHtml).toContain("No hay despachos en esta página.");

    const qty = renderToStaticMarkup(
      React.createElement(Quantities, {
        item: {
          onHandKg: "100.000",
          reservedKg: "20.000",
          unreservedKg: "80.000",
          inTransitKg: "10.000",
          deliveredKg: "50.000",
        },
      }),
    );
    expect(qty).toContain("80.000 kg");

    const adm = renderToStaticMarkup(
      React.createElement(AdmissionForm, {
        lots: [
          { id: "l1", totalKg: "90.000", stockEntryId: null },
          { id: "l2", totalKg: "40.000", stockEntryId: "se-1" },
        ],
        busy: false,
        onCommand: async () => true,
      }),
    );
    expect(adm).toContain("l1 · 90.000 kg");
    expect(adm).not.toContain("l2 · 40.000 kg");

    const logHtml = renderToStaticMarkup(
      React.createElement(Logistics, { centers: [SAMPLE_CENTER] }),
    );
    expect(logHtml).toContain("Centro de Acopio Norte");

    const filtersHtml = renderToStaticMarkup(
      React.createElement(ReportFilters, {
        centers: [SAMPLE_CENTER],
        filters: {
          centerId: "center-norte",
          from: "2026-12-01T00:00:00.000",
          to: "2026-12-07T00:00:00.000",
          state: "",
          lotId: "",
        },
        loading: false,
        onChange: () => {},
        onSubmit: () => {},
      }),
    );
    expect(filtersHtml).toContain("Centro de Acopio Norte");

    const tableHtml = renderToStaticMarkup(
      React.createElement(ReportTable, {
        items: [
          {
            shipmentId: "sh-1",
            lotId: "lot-1",
            centerName: "Acopio Ficticio Norte",
            state: "delivered",
            quantityKg: "80.000",
            receivedKg: "80.000",
            departedAt: "2026-12-05T10:00:00.000Z",
            deliveredAt: "2026-12-06T10:00:00.000Z",
            durationSeconds: 3600,
          },
        ],
      }),
    );
    expect(tableHtml).toContain("Centro de Acopio Norte");
    expect(tableHtml).toContain("80.000");

    const reportHtml = renderToStaticMarkup(
      React.createElement(ShipmentReport, { centers: [SAMPLE_CENTER] }),
    );
    expect(reportHtml).toContain("Centro de Acopio Norte");
  });
});
