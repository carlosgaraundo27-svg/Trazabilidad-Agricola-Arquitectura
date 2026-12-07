import React, { useEffect, useState } from "react";
import {
  formatLimaLocalDateTime,
  parseLimaDateTimeInput,
} from "./dateValidation.js";

export function TextField({ label, value, onChange, ...props }) {
  return (
    <label>
      {label}
      <input
        {...props}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function TimeField({ label, value, onChange }) {
  const formatted = formatLimaLocalDateTime(value);
  const [draft, setDraft] = useState(formatted);
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    setDraft(formatted);
    if (formatted || !value) setValidationError("");
  }, [formatted, value]);

  function handleChange(raw) {
    setDraft(raw);
    const parsed = parseLimaDateTimeInput(raw);
    if (!parsed.ok) {
      setValidationError(parsed.error);
      onChange("");
      return;
    }
    setValidationError("");
    onChange(parsed.value);
  }

  return (
    <div className="field-group">
      <TextField
        label={label + " (hora de Lima)"}
        type="datetime-local"
        step="0.001"
        min="2000-01-01T00:00"
        max="2100-12-31T23:59"
        value={draft}
        onChange={handleChange}
        aria-invalid={validationError ? "true" : undefined}
      />
      {validationError && <p role="alert">{validationError}</p>}
    </div>
  );
}

export function MetadataFields({ value, onChange }) {
  const set = (name) => (v) => onChange({ ...value, [name]: v });
  return (
    <div className="quality-fields">
      <TimeField
        label="Momento de medición"
        value={value.measuredAt}
        onChange={set("measuredAt")}
      />
      <TextField
        label="Responsable de la observación"
        value={value.observedBy}
        onChange={set("observedBy")}
        maxLength={500}
      />
      <TextField
        label="Procedencia / evidencia original"
        value={value.provenance}
        onChange={set("provenance")}
        maxLength={500}
      />
      <TextField
        label="Método documentado"
        value={value.method}
        onChange={set("method")}
        maxLength={500}
      />
    </div>
  );
}

export const blankMetadata = () => ({
  measuredAt: "",
  observedBy: "",
  provenance: "",
  method: "",
});
