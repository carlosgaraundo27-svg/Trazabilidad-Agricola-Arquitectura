import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, jest } from "@jest/globals";
import {
  ShipmentDetail,
  shipmentStates,
} from "../../web/logistics/ShipmentDetail.jsx";
import { TransportForm } from "../../web/logistics/TransportForm.jsx";
import { LogisticsHistory } from "../../web/logistics/LogisticsHistory.jsx";
import {
  AdmissionForm,
  InventoryDetail,
} from "../../web/logistics/InventoryPanel.jsx";
import { PublicationEditor } from "../../web/publication/PublicationEditor.jsx";
import { EvaluationOutcome } from "../../web/quality/EvaluationOutcome.jsx";
import { ReceiptTemperatures } from "../../web/quality/ReceiptTemperatures.jsx";
import { WeightFields } from "../../web/quality/WeightFields.jsx";
import { TemperatureFields } from "../../web/quality/TemperatureFields.jsx";
import { DryDiscardFields } from "../../web/quality/DryDiscardFields.jsx";
import { ReceiptTemperatureFields } from "../../web/intake/ReceiptTemperatureFields.jsx";
import {
  MetadataFields,
  TextField,
  blankMetadata,
} from "../../web/measurements/ObservationFields.jsx";
import { noCache, redisCache } from "../../server/adapters/public-cache.js";

function walkElements(node, visit) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const child of node) walkElements(child, visit);
    return;
  }
  visit(node);
  if (node.props?.children) walkElements(node.props.children, visit);
}

function findAll(tree, predicate) {
  const matches = [];
  walkElements(tree, (el) => {
    if (predicate(el)) matches.push(el);
  });
  return matches;
}

function withFakeFormData(entries, fn) {
  const OriginalFormData = globalThis.FormData;
  globalThis.FormData = class FakeFormData {
    constructor() {
      this._entries = Object.entries(entries);
    }
    get(key) {
      const found = this._entries.find(([k]) => k === key);
      return found ? found[1] : null;
    }
    [Symbol.iterator]() {
      return this._entries[Symbol.iterator]();
    }
  };
  try {
    return fn();
  } finally {
    globalThis.FormData = OriginalFormData;
  }
}

const ALL_LOGISTICS_ACTIONS = [
  "inventory:admit",
  "inventory:release",
  "shipment:create",
  "shipment:update",
  "shipment:reserve",
  "shipment:dispatch",
  "shipment:cancel",
  "shipment:deliver",
];

function makeShipment(overrides = {}) {
  return {
    id: "sh-001",
    lotId: "lot-001",
    version: 3,
    state: "draft",
    quantityKg: "150.000",
    destinationLabel: "Planta Empaque Callao",
    transport: {
      guideReference: "GR-2026-01",
      vehicleLabel: "Camión Refrigerado 1",
      plate: "ABC-123",
      driverName: "Carlos Quispe",
      sealReference: "PREC-99",
    },
    inventory: {
      version: 7,
      onHandKg: "150.000",
      reservedKg: "0.000",
      unreservedKg: "150.000",
      inTransitKg: "0.000",
      deliveredKg: "0.000",
    },
    delivery: null,
    ...overrides,
  };
}

describe("web/logistics: ShipmentDetail, TransportForm, LogisticsHistory e InventoryPanel", () => {
  it("renderiza los 5 estados de ShipmentDetail y ejecuta reserva, salida, cancelación, entrega e historial", () => {
    expect(shipmentStates.in_transit).toBe("En tránsito");

    const onCommand = jest.fn();
    const onHistory = jest.fn();

    // 1. Estado draft: permite reservar, editar transporte y cancelar
    const draftItem = makeShipment({ state: "draft" });
    const draftHtml = renderToStaticMarkup(
      React.createElement(ShipmentDetail, {
        item: draftItem,
        actions: ALL_LOGISTICS_ACTIONS,
        busy: false,
        onCommand,
        onHistory,
      }),
    );
    expect(draftHtml).toContain("En preparación");
    expect(draftHtml).toContain("Reservar lote completo");
    expect(draftHtml).toContain("Transporte antes de salida");
    expect(draftHtml).not.toContain(
      "Edición ordinaria, cancelación y devolución bloqueadas",
    );

    const draftTree = ShipmentDetail({
      item: draftItem,
      actions: ALL_LOGISTICS_ACTIONS,
      busy: false,
      onCommand,
      onHistory,
    });
    const reserveBtn = findAll(
      draftTree,
      (el) =>
        el.type === "button" && el.props?.children === "Reservar lote completo",
    )[0];
    reserveBtn.props.onClick();
    expect(onCommand).toHaveBeenCalledWith(
      "/shipments/sh-001/reservation",
      { expectedVersion: 3, expectedInventoryVersion: 7 },
      "shipment",
    );

    const historyBtn = findAll(
      draftTree,
      (el) =>
        el.type === "button" &&
        el.props?.children === "Consultar historial del despacho",
    )[0];
    historyBtn.props.onClick();
    expect(onHistory).toHaveBeenCalledWith("shipment", "sh-001");

    // 2. Estado reserved con transporte incompleto bloquea Confirmar salida
    const reservedIncomplete = makeShipment({
      state: "reserved",
      destinationLabel: "",
    });
    const incompleteHtml = renderToStaticMarkup(
      React.createElement(ShipmentDetail, {
        item: reservedIncomplete,
        actions: ALL_LOGISTICS_ACTIONS,
        busy: false,
        onCommand,
        onHistory,
      }),
    );
    expect(incompleteHtml).toContain(
      "Reserva activa sin vencimiento automático",
    );
    expect(incompleteHtml).toContain(
      "Completa el transporte y el destino para confirmar la salida.",
    );

    // 3. Estado reserved completo: envío de salida y cancelación
    const reservedComplete = makeShipment({ state: "reserved" });
    const reservedTree = ShipmentDetail({
      item: reservedComplete,
      actions: ALL_LOGISTICS_ACTIONS,
      busy: false,
      onCommand,
      onHistory,
    });
    const forms = findAll(reservedTree, (el) => el.type === "form");
    expect(forms).toHaveLength(2);

    withFakeFormData({ at: "2026-12-06T10:30:00.000" }, () => {
      forms[0].props.onSubmit({
        preventDefault: jest.fn(),
        currentTarget: {},
      });
    });
    expect(onCommand).toHaveBeenCalledWith(
      "/shipments/sh-001/departure",
      {
        expectedVersion: 3,
        expectedInventoryVersion: 7,
        departedAt: "2026-12-06T15:30:00.000Z",
      },
      "shipment",
    );

    withFakeFormData({ reason: "Reprogramación de cliente" }, () => {
      forms[1].props.onSubmit({
        preventDefault: jest.fn(),
        currentTarget: {},
      });
    });
    expect(onCommand).toHaveBeenCalledWith(
      "/shipments/sh-001/cancellation",
      {
        expectedVersion: 3,
        expectedInventoryVersion: 7,
        reason: "Reprogramación de cliente",
      },
      "shipment",
    );

    // 4. Estado in_transit: muestra datos bloqueados y formulario de entrega total
    const inTransitItem = makeShipment({ state: "in_transit" });
    const transitHtml = renderToStaticMarkup(
      React.createElement(ShipmentDetail, {
        item: inTransitItem,
        actions: ALL_LOGISTICS_ACTIONS,
        busy: false,
        onCommand,
        onHistory,
      }),
    );
    expect(transitHtml).toContain("GR-2026-01");
    expect(transitHtml).toContain("Confirmar entrega total");
    expect(transitHtml).toContain(
      "Edición ordinaria, cancelación y devolución bloqueadas",
    );

    const transitTree = ShipmentDetail({
      item: inTransitItem,
      actions: ALL_LOGISTICS_ACTIONS,
      busy: false,
      onCommand,
      onHistory,
    });
    const deliveryForm = findAll(transitTree, (el) => el.type === "form")[0];
    withFakeFormData(
      {
        receivedKg: "150.000",
        at: "2026-12-06T14:00:00.000",
        evidenceRef: "Acta entrega #45",
      },
      () => {
        deliveryForm.props.onSubmit({
          preventDefault: jest.fn(),
          currentTarget: {},
        });
      },
    );
    expect(onCommand).toHaveBeenCalledWith(
      "/shipments/sh-001/delivery",
      {
        expectedVersion: 3,
        expectedInventoryVersion: 7,
        receivedKg: "150.000",
        deliveredAt: "2026-12-06T19:00:00.000Z",
        evidenceRef: "Acta entrega #45",
      },
      "shipment",
    );

    // 5. Estado delivered con registro de entrega
    const deliveredHtml = renderToStaticMarkup(
      React.createElement(ShipmentDetail, {
        item: makeShipment({
          state: "delivered",
          delivery: {
            receivedKg: "150.000",
            deliveredAt: "2026-12-06T19:00:00.000Z",
            evidenceRef: "Acta entrega #45",
          },
        }),
        actions: ALL_LOGISTICS_ACTIONS,
        busy: false,
        onCommand,
        onHistory,
      }),
    );
    expect(deliveredHtml).toContain("Entrega registrada: 150.000 kg");
    expect(deliveredHtml).toContain("Acta entrega #45");
  });

  it("TransportForm normaliza campos en blanco a null y envía PUT con motivo de corrección", async () => {
    const onCommand = jest.fn(async () => true);
    const emptyTransportItem = makeShipment({
      destinationLabel: null,
      transport: {
        guideReference: null,
        vehicleLabel: null,
        plate: null,
        driverName: null,
        sealReference: null,
      },
    });
    const html = renderToStaticMarkup(
      React.createElement(TransportForm, {
        item: emptyTransportItem,
        busy: false,
        onCommand,
      }),
    );
    expect(html).toContain("Guardar transporte");

    const tree = TransportForm({
      item: makeShipment(),
      busy: false,
      onCommand,
    });
    await withFakeFormData(
      {
        guideReference: "  GR-02  ",
        vehicleLabel: "   ",
        plate: "XYZ-789",
        driverName: "Luis Prado",
        sealReference: "",
        destinationLabel: "   ",
        reason: "Corrección de placa",
      },
      () =>
        tree.props.onSubmit({ preventDefault: jest.fn(), currentTarget: {} }),
    );
    expect(onCommand).toHaveBeenCalledWith(
      "/shipments/sh-001/transport",
      {
        expectedVersion: 3,
        transport: {
          guideReference: "GR-02",
          vehicleLabel: null,
          plate: "XYZ-789",
          driverName: "Luis Prado",
          sealReference: null,
        },
        destinationLabel: null,
        reason: "Corrección de placa",
      },
      "shipment",
      "PUT",
    );
  });

  it("LogisticsHistory renderiza movimientos, corrección de transporte con nulos, estado vacío y paginación", () => {
    const onPage = jest.fn();
    const historyWithCorrection = {
      kind: "shipment",
      offset: 100,
      data: {
        snapshotVersion: 4,
        items: [
          {
            id: "ev-1",
            kind: "transport_corrected",
            amountKg: "150.000",
            occurredAt: "2026-12-06T12:00:00.000Z",
            actorId: "u-log-1",
            payload: {
              reason: "Cambio de camión",
              before: { transport: { guideReference: null, plate: "OLD-1" } },
              after: { transport: { guideReference: "GR-09", plate: null } },
            },
          },
          ...Array.from({ length: 99 }, (_, i) => ({
            id: `ev-${i + 2}`,
            kind: "reserved",
            occurredAt: "2026-12-06T12:05:00.000Z",
            actorId: "u-log-1",
          })),
        ],
      },
    };
    const html = renderToStaticMarkup(
      React.createElement(LogisticsHistory, {
        history: historyWithCorrection,
        busy: false,
        onPage,
      }),
    );
    expect(html).toContain("Historial del despacho");
    expect(html).toContain("Corrección de transporte");
    expect(html).toContain("Sin registrar");
    expect(html).toContain("GR-09");
    expect(html).toContain("Motivo: Cambio de camión");

    const tree = LogisticsHistory({
      history: historyWithCorrection,
      busy: false,
      onPage,
    });
    const buttons = findAll(tree, (el) => el.type === "button");
    buttons[0].props.onClick();
    buttons[1].props.onClick();
    expect(onPage).toHaveBeenNthCalledWith(1, 0);
    expect(onPage).toHaveBeenNthCalledWith(2, 200);

    const emptyHtml = renderToStaticMarkup(
      React.createElement(LogisticsHistory, {
        history: {
          kind: "entry",
          offset: 0,
          data: { snapshotVersion: 1, items: [] },
        },
        busy: false,
        onPage,
      }),
    );
    expect(emptyHtml).toContain("Movimientos de inventario");
    expect(emptyHtml).toContain("No hay hechos en esta página.");
  });

  it("AdmissionForm e InventoryDetail ejecutan callbacks de admisión, liberación, despacho y movimientos", async () => {
    const onCommand = jest.fn(async () => true);
    const onHistory = jest.fn();
    const reset = jest.fn();

    const admTree = AdmissionForm({
      lots: [{ id: "lot-9", totalKg: "90.000", stockEntryId: null }],
      busy: false,
      onCommand,
    });
    const admForm = findAll(admTree, (el) => el.type === "form")[0];
    await withFakeFormData(
      {
        lotId: "lot-9",
        verifiedKg: "90.000",
        reference: "A-9",
        evidenceRef: "B-9",
      },
      () =>
        admForm.props.onSubmit({
          preventDefault: jest.fn(),
          currentTarget: { reset },
        }),
    );
    expect(onCommand).toHaveBeenCalledWith(
      "/inventory/entries",
      {
        lotId: "lot-9",
        verifiedKg: "90.000",
        reference: "A-9",
        evidenceRef: "B-9",
      },
      "entry",
    );
    expect(reset).toHaveBeenCalledTimes(1);

    const invTree = InventoryDetail({
      item: {
        id: "se-9",
        lotId: "lot-9",
        version: 2,
        disposition: "quarantine",
        admittedKg: "90.000",
        onHandKg: "90.000",
        reservedKg: "0.000",
        unreservedKg: "90.000",
        inTransitKg: "0.000",
        deliveredKg: "0.000",
        qualitySummary: {
          evaluationState: "closed",
          qualityResult: "accepted",
        },
        contributions: [],
      },
      actions: ["inventory:release", "shipment:create"],
      busy: false,
      onCommand,
      onHistory,
    });
    const relForm = findAll(invTree, (el) => el.type === "form")[0];
    withFakeFormData({ reason: "Calidad aprobada" }, () => {
      relForm.props.onSubmit({ preventDefault: jest.fn(), currentTarget: {} });
    });
    expect(onCommand).toHaveBeenCalledWith(
      "/inventory/entries/se-9/release",
      { expectedVersion: 2, reason: "Calidad aprobada" },
      "entry",
    );

    const buttons = findAll(invTree, (el) => el.type === "button");
    buttons
      .find((b) => b.props.children === "Preparar despacho completo")
      .props.onClick();
    buttons
      .find((b) => b.props.children === "Consultar movimientos")
      .props.onClick();
    expect(onCommand).toHaveBeenCalledWith(
      "/shipments",
      { stockEntryId: "se-9" },
      "shipment",
    );
    expect(onHistory).toHaveBeenCalledWith("entry", "se-9");
  });
});

describe("web/quality y web/publication: EvaluationOutcome, ReceiptTemperatures, WeightFields, TemperatureFields y PublicationEditor", () => {
  it("EvaluationOutcome renderiza cerrada, borrador con bloqueo/sucio y ejecuta cierre manual", () => {
    const command = jest.fn();

    const closedHtml = renderToStaticMarkup(
      React.createElement(EvaluationOutcome, {
        evaluation: {
          id: "ev-1",
          version: 2,
          evaluationState: "closed",
          qualityResult: "accepted",
          note: "Cumple estándares",
          closedBy: "u-qa-1",
          closedAt: "2026-12-06T12:00:00.000Z",
          missingReceiptTemperatureIds: [],
        },
        actions: ["quality:close"],
        busy: false,
        pending: null,
        dirty: false,
        command,
      }),
    );
    expect(closedHtml).toContain("Resultado manual: Aprobado");
    expect(closedHtml).toContain("Evaluación protegida");

    const draftDirtyHtml = renderToStaticMarkup(
      React.createElement(EvaluationOutcome, {
        evaluation: {
          id: "ev-2",
          version: 1,
          evaluationState: "draft",
          missingReceiptTemperatureIds: ["rec-1"],
        },
        actions: ["quality:close"],
        busy: false,
        pending: null,
        dirty: true,
        command,
      }),
    );
    expect(draftDirtyHtml).toContain("Guarde el borrador antes de cerrar.");
    expect(draftDirtyHtml).toContain("Cerrar evaluación definitivamente");

    const draftTree = EvaluationOutcome({
      evaluation: {
        id: "ev-2",
        version: 4,
        evaluationState: "draft",
        missingReceiptTemperatureIds: [],
      },
      actions: ["quality:close"],
      busy: false,
      pending: null,
      dirty: false,
      command,
    });
    const form = findAll(draftTree, (el) => el.type === "form")[0];
    withFakeFormData(
      { result: "observed", note: "Revisar materia seca en destino" },
      () => {
        form.props.onSubmit({ preventDefault: jest.fn(), currentTarget: {} });
      },
    );
    expect(command).toHaveBeenCalledWith(
      "/quality/evaluations/ev-2/closure",
      "POST",
      {
        expectedVersion: 4,
        result: "observed",
        note: "Revisar materia seca en destino",
      },
    );
  });

  it("ReceiptTemperatures distingue recepciones con temperatura original de las pendientes", () => {
    const htmlWithMissing = renderToStaticMarkup(
      React.createElement(ReceiptTemperatures, {
        missing: ["rec-2"],
        items: [
          {
            receiptId: "rec-1",
            reference: "REC-001",
            temperature: {
              id: "tmp-1",
              value: "6.4",
              measuredAt: "2026-12-06T14:30:00.000Z",
              recordedAt: "2026-12-06T14:35:00.000Z",
              provenance: "Termómetro calibrado #2",
              observedBy: "Inspector Acopio",
              method: "Sonda pulpa",
              recordedBy: "u-acopio-1",
            },
          },
          {
            receiptId: "rec-2",
            reference: "REC-002",
            temperature: null,
          },
        ],
      }),
    );
    expect(htmlWithMissing).toContain("Cierre bloqueado: 1 recepción(es)");
    expect(htmlWithMissing).toContain("6.4 °C");
    expect(htmlWithMissing).toContain("Termómetro calibrado #2");
    expect(htmlWithMissing).toContain("Pendiente: sin temperatura original.");

    const htmlComplete = renderToStaticMarkup(
      React.createElement(ReceiptTemperatures, {
        missing: [],
        items: [],
      }),
    );
    expect(htmlComplete).toContain(
      "Todas las recepciones tienen temperatura original documentada.",
    );
  });

  it("WeightFields y TemperatureFields renderizan observaciones y disparan alta, edición y eliminación", () => {
    const arrayChange = jest.fn();
    const remove = jest.fn();
    const change = jest.fn();

    const wCapture = {
      weights: [
        {
          fruitReference: "F-01",
          value: "245.5",
          unit: "g/fruto",
          measuredAt: "2026-12-06T15:00:00.000Z",
          observedBy: "QA",
          provenance: "Balanza 1",
          method: "Directo",
        },
      ],
      temperatures: [
        {
          value: "5.8",
          unit: "°C",
          stage: "post_consolidation",
          sourceReceiptId: null,
          measuredAt: "2026-12-06T15:05:00.000Z",
          observedBy: "QA",
          provenance: "Sonda 3",
          method: "Pulpa",
        },
      ],
    };

    const wHtml = renderToStaticMarkup(
      React.createElement(WeightFields, {
        capture: wCapture,
        editable: true,
        busy: false,
        arrayChange,
        remove,
        change,
      }),
    );
    expect(wHtml).toContain("Fruto 1");
    expect(wHtml).toContain("245.5");

    const wTree = WeightFields({
      capture: wCapture,
      editable: true,
      busy: false,
      arrayChange,
      remove,
      change,
    });
    const wButtons = findAll(wTree, (el) => el.type === "button");
    wButtons[0].props.onClick();
    wButtons[1].props.onClick();
    expect(remove).toHaveBeenCalledWith("weights", 0);
    expect(change).toHaveBeenCalledWith(
      "weights",
      expect.arrayContaining([
        expect.objectContaining({ unit: "g/fruto", fruitReference: "" }),
      ]),
    );
    const wFields = findAll(
      wTree,
      (el) => typeof el.props?.onChange === "function",
    );
    wFields[0].props.onChange("F-02");
    wFields[1].props.onChange("250.0");
    wFields[2].props.onChange({ ...wCapture.weights[0], observedBy: "QA2" });
    expect(arrayChange).toHaveBeenCalledTimes(3);

    const tHtml = renderToStaticMarkup(
      React.createElement(TemperatureFields, {
        capture: wCapture,
        editable: true,
        busy: false,
        arrayChange,
        remove,
        change,
      }),
    );
    expect(tHtml).toContain("Lectura 1");
    expect(tHtml).toContain("5.8");

    const tTree = TemperatureFields({
      capture: wCapture,
      editable: true,
      busy: false,
      arrayChange,
      remove,
      change,
    });
    const tButtons = findAll(tTree, (el) => el.type === "button");
    tButtons[0].props.onClick();
    tButtons[1].props.onClick();
    expect(remove).toHaveBeenCalledWith("temperatures", 0);
    expect(change).toHaveBeenCalledWith(
      "temperatures",
      expect.arrayContaining([
        expect.objectContaining({
          unit: "°C",
          stage: "post_consolidation",
          sourceReceiptId: null,
        }),
      ]),
    );
    const tFields = findAll(
      tTree,
      (el) => typeof el.props?.onChange === "function",
    );
    tFields[0].props.onChange("6.1");
    tFields[1].props.onChange({ ...wCapture.temperatures[0], method: "IR" });
    expect(arrayChange).toHaveBeenCalledTimes(5);
  });

  it("PublicationEditor renderiza estados publicada (con QR y retiro) y retirada", () => {
    const publishedHtml = renderToStaticMarkup(
      React.createElement(PublicationEditor, {
        item: {
          lotId: "lot-pub-1",
          version: 2,
          state: "published",
          url: "https://traza.example.test/q/pub-1",
          content: {
            lotCode: "VV-2026-01",
            stages: [
              { stage: "harvest", date: "2026-12-05", description: "Cosecha" },
            ],
          },
          history: [
            {
              version: 2,
              state: "published",
              occurredAt: "2026-12-06T12:00:00.000Z",
              actorId: "u-pub-1",
            },
          ],
        },
        actions: ["publication:publish", "publication:withdraw"],
        busy: false,
        pending: null,
        onCommand: jest.fn(),
      }),
    );
    expect(publishedHtml).toContain("Publicada");
    expect(publishedHtml).toContain("/api/v1/publications/lots/lot-pub-1/qr");
    expect(publishedHtml).toContain("Retirar publicación");
    expect(publishedHtml).toContain("https://traza.example.test/q/pub-1");

    const withdrawnHtml = renderToStaticMarkup(
      React.createElement(PublicationEditor, {
        item: {
          lotId: "lot-pub-2",
          version: 3,
          state: "withdrawn",
          history: [],
        },
        actions: [],
        busy: false,
        pending: null,
        onCommand: jest.fn(),
      }),
    );
    expect(withdrawnHtml).toContain("Retirada");
    expect(withdrawnHtml).not.toContain("Retirar publicación");
  });

  it("ReceiptTemperatureFields activa, edita y desactiva la temperatura original de recepción", () => {
    const onChange = jest.fn();
    const emptyTree = ReceiptTemperatureFields({
      value: null,
      onChange,
      busy: false,
    });
    const enableCheckbox = findAll(
      emptyTree,
      (el) => el.type === "input" && el.props?.type === "checkbox",
    )[0];
    enableCheckbox.props.onChange({ target: { checked: true } });
    expect(onChange).toHaveBeenLastCalledWith({
      ...blankMetadata(),
      value: "",
      unit: "°C",
    });

    const populated = {
      ...blankMetadata(),
      value: "11.5",
      unit: "°C",
      observedBy: "Ana Ruiz",
    };
    const populatedTree = ReceiptTemperatureFields({
      value: populated,
      onChange,
      busy: false,
    });
    const disableCheckbox = findAll(
      populatedTree,
      (el) => el.type === "input" && el.props?.type === "checkbox",
    )[0];
    disableCheckbox.props.onChange({ target: { checked: false } });
    expect(onChange).toHaveBeenLastCalledWith(null);

    const tempField = findAll(
      populatedTree,
      (el) => el.type === TextField && el.props?.label?.includes("Temperatura"),
    )[0];
    tempField.props.onChange("12.3");
    expect(onChange).toHaveBeenLastCalledWith({ ...populated, value: "12.3" });
  });

  it("DryDiscardFields y MetadataFields actualizan y retiran materia seca y conteos de muestra", () => {
    const scalar = jest.fn();
    const change = jest.fn();
    const removeSection = jest.fn();

    const emptyTree = DryDiscardFields({
      capture: { dryMatter: null, discard: null },
      editable: true,
      busy: false,
      scalar,
      change,
      removeSection,
    });
    const addButtons = findAll(emptyTree, (el) => el.type === "button");
    addButtons[0].props.onClick();
    addButtons[1].props.onClick();
    expect(change).toHaveBeenCalledWith(
      "dryMatter",
      expect.objectContaining({ unit: "%", value: "" }),
    );
    expect(change).toHaveBeenCalledWith(
      "discard",
      expect.objectContaining({ inspectedCount: "", discardedCount: "" }),
    );

    const populatedTree = DryDiscardFields({
      capture: {
        dryMatter: { ...blankMetadata(), value: "23.5", unit: "%" },
        discard: { ...blankMetadata(), inspectedCount: 20, discardedCount: 2 },
      },
      editable: true,
      busy: false,
      scalar,
      change,
      removeSection,
    });
    const fields = findAll(populatedTree, (el) => el.type === TextField);
    fields[0].props.onChange("24.1");
    fields[1].props.onChange("30");
    fields[2].props.onChange("0");
    expect(scalar).toHaveBeenCalledWith("dryMatter", "value", "24.1");
    expect(scalar).toHaveBeenCalledWith("discard", "inspectedCount", 30);
    expect(scalar).toHaveBeenCalledWith("discard", "discardedCount", 0);

    const metaBlocks = findAll(
      populatedTree,
      (el) => el.type === MetadataFields,
    );
    metaBlocks[0].props.onChange({
      ...blankMetadata(),
      value: "23.5",
      unit: "%",
      method: "Estufa",
    });
    metaBlocks[1].props.onChange({
      ...blankMetadata(),
      inspectedCount: 20,
      discardedCount: 2,
      method: "Conteo visual",
    });

    const removeButtons = findAll(populatedTree, (el) => el.type === "button");
    removeButtons[0].props.onClick();
    removeButtons[1].props.onClick();
    expect(removeSection).toHaveBeenCalledWith("dryMatter");
    expect(removeSection).toHaveBeenCalledWith("discard");

    const fallbackTree = DryDiscardFields({
      capture: {
        dryMatter: { ...blankMetadata(), value: "23.5", unit: "%" },
        discard: { ...blankMetadata(), inspectedCount: 10, discardedCount: 1 },
      },
      editable: true,
      busy: false,
      scalar,
      change,
    });
    const fallbackButtons = findAll(fallbackTree, (el) => el.type === "button");
    fallbackButtons[0].props.onClick();
    fallbackButtons[1].props.onClick();
    expect(change).toHaveBeenCalledWith("dryMatter", null);
    expect(change).toHaveBeenCalledWith("discard", null);

    const onMetaChange = jest.fn();
    const metaTree = MetadataFields({
      value: blankMetadata(),
      onChange: onMetaChange,
    });
    const metaTextFields = findAll(metaTree, (el) => el.type === TextField);
    metaTextFields[0].props.onChange("Ing. Rosa");
    expect(onMetaChange).toHaveBeenCalledWith(
      expect.objectContaining({ observedBy: "Ing. Rosa" }),
    );
    const inputTree = TextField({
      label: "Método",
      value: null,
      onChange: onMetaChange,
    });
    const inputEl = findAll(inputTree, (el) => el.type === "input")[0];
    inputEl.props.onChange({ target: { value: "Horno 105C" } });
    expect(onMetaChange).toHaveBeenLastCalledWith("Horno 105C");
  });

  it("public-cache devuelve noCache sin URL y falla cerrado cuando Redis no está listo", async () => {
    expect(redisCache("")).toBe(noCache);
    expect(await noCache.get("k")).toBeNull();
    await expect(noCache.set("k", "v", 60)).resolves.toBeUndefined();
    await expect(noCache.delete("k")).resolves.toBeUndefined();
    await expect(noCache.close()).resolves.toBeUndefined();

    const logs = [];
    const cache = redisCache("redis://127.0.0.1:1", (entry) =>
      logs.push(entry),
    );
    try {
      expect(() => cache.get("pub:lot-1")).toThrow("Cache unavailable");
      expect(() => cache.set("pub:lot-1", "{}", 30)).toThrow(
        "Cache unavailable",
      );
      expect(() => cache.delete("pub:lot-1")).toThrow("Cache unavailable");
    } finally {
      await cache.close();
    }
  });
});
