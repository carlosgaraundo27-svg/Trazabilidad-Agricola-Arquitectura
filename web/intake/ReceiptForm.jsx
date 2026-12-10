import React from "react";
import { ReceiptTemperatureFields } from "./ReceiptTemperatureFields.jsx";
import { formatParcelName, formatProducerName } from "../displayFormat.js";
import { ParcelLocationSummary } from "../maps/ParcelMapPreview.jsx";

function preview(gross, tare) {
  const valid = /^(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,3})?$/;
  if (!valid.test(gross) || !valid.test(tare)) return "—";
  const milli = (s) => {
    const [w, d = ""] = s.split(".");
    return BigInt(w) * 1000n + BigInt(d.padEnd(3, "0"));
  };
  const n = milli(gross) - milli(tare);
  return n > 0n
    ? String(n / 1000n) + "." + String(n % 1000n).padStart(3, "0")
    : "—";
}

export function ReceiptForm({
  origins,
  parcelLocations = null,
  initialPreLotId = "",
  busy,
  onReceive,
}) {
  const [preLotId, setPreLotId] = React.useState(initialPreLotId),
    [gross, setGross] = React.useState(""),
    [tare, setTare] = React.useState("0"),
    [temperature, setTemperature] = React.useState(null);
  const selected = origins.find((o) => o.id === preLotId);
  const selectedLocation = selected
    ? {
        latitude:
          selected.latitude ??
          parcelLocations?.get(selected.parcelId)?.latitude,
        longitude:
          selected.longitude ??
          parcelLocations?.get(selected.parcelId)?.longitude,
      }
    : null;

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (
      await onReceive({ ...values, ...(temperature ? { temperature } : {}) })
    ) {
      form.reset();
      setPreLotId("");
      setGross("");
      setTare("0");
      setTemperature(null);
    }
  }

  return (
    <section aria-labelledby="receive-title">
      <h2 id="receive-title">Registrar recepción completa</h2>
      <form onSubmit={submit}>
        <label htmlFor="receipt-prelot">Pre-lote a recibir</label>
        <select
          id="receipt-prelot"
          name="preLotId"
          value={preLotId}
          onChange={(e) => setPreLotId(e.target.value)}
          required
          disabled={busy}
        >
          <option value="">Seleccionar…</option>
          {origins.map((o) => (
            <option key={o.id} value={o.id}>
              {formatParcelName(o.parcelName)} · {o.quantity} {o.unit} · {o.id}
            </option>
          ))}
        </select>
        {selected && (
          <div className="origin-summary">
            <p style={{ margin: 0 }}>
              <strong>
                {formatProducerName(selected.producerName)} /{" "}
                {formatParcelName(selected.parcelName)}
              </strong>
              <br />
              Cosecha local: {selected.localHarvestDate} · Declarado:{" "}
              {selected.quantity} {selected.unit}
            </p>
            <ParcelLocationSummary
              key={selected.parcelId ?? selected.id}
              compact
              label="Ubicación de origen"
              parcelName={selected.parcelName}
              producerName={selected.producerName}
              latitude={selectedLocation?.latitude}
              longitude={selectedLocation?.longitude}
            />
          </div>
        )}
        {!origins.length && (
          <p className="muted">
            No hay pre-lotes pendientes de recibir en la lista.
          </p>
        )}
        <label>
          <span>Referencia de recepción</span>
          <input
            name="reference"
            maxLength={120}
            placeholder="Ej. REC-2026-001"
            required
            disabled={busy}
          />
        </label>
        <div className="coordinates">
          <label>
            Peso bruto (kg)
            <input
              name="grossKg"
              inputMode="decimal"
              value={gross}
              onChange={(e) => setGross(e.target.value)}
              pattern="(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,3})?"
              placeholder="Ej. 120.500"
              required
              disabled={busy}
            />
          </label>
          <label>
            Tara (kg)
            <input
              name="tareKg"
              inputMode="decimal"
              value={tare}
              onChange={(e) => setTare(e.target.value)}
              pattern="(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,3})?"
              required
              disabled={busy}
            />
          </label>
        </div>
        <p className="net-preview">
          <span>Neto calculado:</span>
          <strong>{preview(gross, tare)} kg</strong>
        </p>
        <label>
          Evidencia del pesaje
          <textarea
            name="evidence"
            maxLength={500}
            rows={2}
            placeholder="Ticket de balanza o referencia verificable"
            required
            disabled={busy}
          />
        </label>
        <ReceiptTemperatureFields
          value={temperature}
          onChange={setTemperature}
          busy={busy}
        />
        <button type="submit" disabled={busy || !origins.length}>
          Registrar recepción
        </button>
      </form>
    </section>
  );
}
