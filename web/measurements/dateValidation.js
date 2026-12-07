export const MIN_OBSERVATION_YEAR = 2000;
export const MAX_OBSERVATION_YEAR = 2100;

const LOCAL_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;

function isValidCalendarParts(year, month, day, hour, minute, second) {
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  if (hour < 0 || hour > 23) return false;
  if (minute < 0 || minute > 59) return false;
  if (second < 0 || second > 59) return false;
  const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return (
    !Number.isNaN(check.getTime()) &&
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day &&
    check.getUTCHours() === hour &&
    check.getUTCMinutes() === minute &&
    check.getUTCSeconds() === second
  );
}

/**
 * Formatea una fecha ISO en formato compatible con input datetime-local (America/Lima)
 * sin lanzar RangeError ante valores vacíos, inválidos o fuera de rango.
 */
export function formatLimaLocalDateTime(isoValue) {
  if (isoValue === null || isoValue === undefined || isoValue === "") {
    return "";
  }
  if (typeof isoValue !== "string") return "";
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return "";
  const year = parsed.getUTCFullYear();
  if (year < MIN_OBSERVATION_YEAR || year > MAX_OBSERVATION_YEAR) return "";
  try {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "America/Lima",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      fractionalSecondDigits: 3,
      hour12: false,
    })
      .format(parsed)
      .replace(" ", "T")
      .replace(",", ".");
  } catch {
    return "";
  }
}

/**
 * Valida y convierte una entrada datetime-local (hora de Lima, UTC-05:00) a ISO UTC.
 * Nunca lanza RangeError; devuelve { ok, value, error }.
 */
export function parseLimaDateTimeInput(
  rawInput,
  {
    minYear = MIN_OBSERVATION_YEAR,
    maxYear = MAX_OBSERVATION_YEAR,
    allowFuture = true,
    now = Date.now(),
  } = {},
) {
  if (rawInput === null || rawInput === undefined) {
    return { ok: true, value: "", error: "" };
  }
  if (typeof rawInput !== "string") {
    return {
      ok: false,
      value: "",
      error: "Ingresa una fecha y hora válida.",
    };
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: true, value: "", error: "" };
  }
  const match = LOCAL_DATETIME_RE.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      value: "",
      error: "Formato de fecha y hora no válido.",
    };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");
  const ms = Number((match[7] ?? "0").padEnd(3, "0"));

  if (year < minYear || year > maxYear) {
    return {
      ok: false,
      value: "",
      error: `La fecha está fuera del rango permitido (${minYear}-${maxYear}).`,
    };
  }
  if (!isValidCalendarParts(year, month, day, hour, minute, second)) {
    return {
      ok: false,
      value: "",
      error: "La fecha ingresada no existe en el calendario.",
    };
  }
  // America/Lima es UTC-05:00 permanente (sin horario de verano).
  const utcMs =
    Date.UTC(year, month - 1, day, hour, minute, second, ms) + 5 * 3600 * 1000;
  const parsed = new Date(utcMs);
  if (Number.isNaN(parsed.getTime())) {
    return {
      ok: false,
      value: "",
      error: "La fecha ingresada no es válida.",
    };
  }
  if (!allowFuture && parsed.getTime() > now) {
    return {
      ok: false,
      value: "",
      error: "La fecha no puede ser posterior al momento actual.",
    };
  }
  return { ok: true, value: parsed.toISOString(), error: "" };
}

/**
 * Valida y convierte una entrada datetime-local en UTC (usada en filtros de reportes)
 * o con zona local (usada en cosecha), sin lanzar RangeError.
 */
export function parseDateTimeToIso(
  rawInput,
  {
    utc = false,
    minYear = MIN_OBSERVATION_YEAR,
    maxYear = MAX_OBSERVATION_YEAR,
  } = {},
) {
  if (rawInput === null || rawInput === undefined || rawInput === "") {
    return { ok: false, value: "", error: "Ingresa una fecha y hora válida." };
  }
  if (typeof rawInput !== "string") {
    return { ok: false, value: "", error: "Ingresa una fecha y hora válida." };
  }
  const trimmed = rawInput.trim();
  const match = LOCAL_DATETIME_RE.exec(trimmed);
  if (!match) {
    return {
      ok: false,
      value: "",
      error: "Formato de fecha y hora no válido.",
    };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");
  const ms = Number((match[7] ?? "0").padEnd(3, "0"));
  if (year < minYear || year > maxYear) {
    return {
      ok: false,
      value: "",
      error: `La fecha está fuera del rango permitido (${minYear}-${maxYear}).`,
    };
  }
  if (!isValidCalendarParts(year, month, day, hour, minute, second)) {
    return {
      ok: false,
      value: "",
      error: "La fecha ingresada no existe en el calendario.",
    };
  }
  const parsed = utc
    ? new Date(Date.UTC(year, month - 1, day, hour, minute, second, ms))
    : new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, value: "", error: "La fecha ingresada no es válida." };
  }
  return { ok: true, value: parsed.toISOString(), error: "" };
}
