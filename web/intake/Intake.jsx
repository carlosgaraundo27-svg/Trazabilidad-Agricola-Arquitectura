import React, { useEffect, useMemo, useRef, useState } from "react";
import { api, listAll } from "../api.js";
import { ReceiptForm } from "./ReceiptForm.jsx";
import { ReceiptList } from "./ReceiptList.jsx";
import { Lots } from "./Lots.jsx";
import { formatCenterName } from "../displayFormat.js";
import { buildParcelLocationIndex } from "../maps/mapConfig.js";
import {
  createIntentTracker,
  createLatestRequestGuard,
} from "./intakeIntent.js";

export function Intake({ user, centers }) {
  const [centerId, setCenterId] = useState(centers[0].id),
    [data, setData] = useState({ origins: [], receipts: [], lots: [] }),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [selected, setSelected] = useState([]);
  const intent = useRef(createIntentTracker()),
    readGuard = useRef(createLatestRequestGuard()),
    inFlight = useRef(false);
  const actions = centers.find((c) => c.id === centerId)?.actions ?? [];

  async function read(center) {
    const query = "?centerId=" + encodeURIComponent(center);
    const [origins, receipts, lots] = await Promise.all([
      listAll("/intake/origins" + query),
      listAll("/intake/receipts" + query),
      listAll("/lots" + query),
    ]);
    return { origins, receipts, lots };
  }

  useEffect(() => {
    let active = true;
    const seq = readGuard.current.next();
    intent.current.reset();
    setBusy(true);
    setError("");
    setMessage("");
    setSelected([]);
    setData({ origins: [], receipts: [], lots: [] });
    read(centerId)
      .then((value) => {
        if (active && readGuard.current.isLatest(seq)) setData(value);
      })
      .catch((e) => {
        if (active && readGuard.current.isLatest(seq)) setError(e.message);
      })
      .finally(() => {
        if (active && readGuard.current.isLatest(seq)) setBusy(false);
      });
    return () => {
      active = false;
      readGuard.current.invalidate();
    };
  }, [centerId]);

  async function refreshCurrentCenter() {
    const seq = readGuard.current.next();
    const targetCenter = centerId;
    setBusy(true);
    try {
      const latest = await read(targetCenter);
      if (readGuard.current.isLatest(seq)) {
        setData(latest);
        setSelected([]);
        setError("");
      }
    } catch (e) {
      if (readGuard.current.isLatest(seq)) setError(e.message);
    } finally {
      if (readGuard.current.isLatest(seq)) setBusy(false);
    }
  }

  async function command(path, body, success) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    const targetCenter = centerId;
    const signature = JSON.stringify({ path, body });
    const key = intent.current.getKey(signature);
    try {
      const result = await api(path, {
        method: "POST",
        body,
        key,
      });
      intent.current.reset();
      setMessage(success + ": " + result.id);
      setSelected([]);
      const seq = readGuard.current.next();
      try {
        const latest = await read(targetCenter);
        if (readGuard.current.isLatest(seq)) setData(latest);
      } catch (refreshError) {
        if (readGuard.current.isLatest(seq)) {
          setError(
            `${refreshError.message} Usa «Actualizar datos» para recargar la vista.`,
          );
        }
      }
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const eligible = data.origins.filter(
    (o) => !data.receipts.some((r) => r.preLotId === o.id),
  );
  const parcelLocations = useMemo(
    () => buildParcelLocationIndex(data.origins),
    [data.origins],
  );
  return (
    <>
      <p className="eyebrow">03 / ACOPIO</p>
      <h1>Recepción y consolidación</h1>
      <p>
        Recibe cada pre-lote, revisa las diferencias y conserva el origen al
        consolidar.
      </p>
      <label className="center-picker">
        Centro de recepción
        <select
          value={centerId}
          onChange={(e) => setCenterId(e.target.value)}
          disabled={busy}
        >
          {centers.map((c) => (
            <option key={c.id} value={c.id}>
              {formatCenterName(c.name)}
            </option>
          ))}
        </select>
      </label>
      <p role="alert">{error}</p>
      <p role="status">{busy ? "Procesando…" : message}</p>
      {error && (
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={refreshCurrentCenter}
        >
          Actualizar datos
        </button>
      )}
      <div className="intake-layout">
        {actions.includes("intake:receive") && (
          <ReceiptForm
            key={centerId}
            origins={eligible}
            parcelLocations={parcelLocations}
            busy={busy}
            onReceive={(values) =>
              command(
                "/intake/receipts",
                { centerId, ...values },
                "Recepción registrada",
              )
            }
          />
        )}
        <div>
          <ReceiptList
            key={centerId}
            receipts={data.receipts}
            parcelLocations={parcelLocations}
            actions={actions}
            user={user}
            busy={busy}
            selected={selected}
            onSelect={(id, checked) =>
              setSelected((old) =>
                checked ? [...old, id] : old.filter((x) => x !== id),
              )
            }
            onCommand={command}
          />
          {actions.includes("lot:consolidate") && (
            <div className="consolidation">
              <p>
                Se aporta el saldo completo de {selected.length} recepción(es).
                Deben compartir productor, parcela, fecha local, organización y
                centro.
              </p>
              <button
                type="button"
                disabled={busy || !selected.length}
                onClick={() =>
                  command(
                    "/lots",
                    {
                      centerId,
                      receiptIds: [...selected].sort((left, right) =>
                        left.localeCompare(right, "en"),
                      ),
                    },
                    "Lote consolidado",
                  )
                }
              >
                Consolidar seleccionadas
              </button>
            </div>
          )}
        </div>
      </div>
      <Lots
        key={centerId}
        lots={data.lots}
        receipts={data.receipts}
        parcelLocations={parcelLocations}
      />
    </>
  );
}
