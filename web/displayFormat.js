/**
 * Formateador exclusivo de presentación visual para datos de ejemplo.
 * No altera identificadores, payloads JSON, contratos REST ni registros en base de datos.
 */

const EXACT_PRODUCERS = new Map([
  ["productora ficticia ana del valle", "Agrícola Valle Sagrado"],
  ["productor ficticio ajeno", "Fundo San Antonio"],
  ["cooperativa ficticia valle verde", "Cooperativa Agraria Valle Verde"],
  ["organización ficticia de aislamiento", "Consorcio Agrícola del Sur"],
]);

const EXACT_PARCELS = new Map([
  ["parcela demo norte", "Parcela Los Laureles - Sector A"],
  ["parcela demo sin asignar", "Parcela Santa Rosa - Sector B"],
  ["parcela de otro ámbito", "Parcela Mirador Sur - Sector C"],
  ["parcela ficticia", "Parcela Los Laureles - Sector A"],
]);

const EXACT_CENTERS = new Map([
  ["acopio ficticio norte", "Centro de Acopio Norte"],
  ["acopio ficticio sur", "Centro de Acopio Sur"],
  ["acopio ficticio ajeno", "Centro de Acopio Regional"],
]);

const ROLE_LABELS = {
  admin: "Administrador",
  collector: "Recolector de campo",
  viewer: "Operador de centro",
};

export function formatProducerName(name) {
  if (!name || typeof name !== "string") return "";
  const trimmed = name.trim();
  const key = trimmed.toLowerCase();
  if (EXACT_PRODUCERS.has(key)) return EXACT_PRODUCERS.get(key);
  const tokens = trimmed.split(/\s+/);
  const first = tokens[0]?.toLowerCase();
  const second = tokens[1]?.toLowerCase();
  if (
    (first === "productor" || first === "productora") &&
    (second === "ficticio" || second === "ficticia")
  ) {
    if (tokens.length === 2) return "Agrícola Valle Sagrado";
    return `Fundo San Antonio · ${tokens.slice(2).join(" ")}`;
  }
  return trimmed;
}

export function formatParcelName(name) {
  if (!name || typeof name !== "string") return "";
  const trimmed = name.trim();
  const key = trimmed.toLowerCase();
  if (EXACT_PARCELS.has(key)) return EXACT_PARCELS.get(key);
  const tokens = trimmed.split(/\s+/);
  if (
    tokens[0]?.toLowerCase() === "parcela" &&
    tokens[1]?.toLowerCase() === "ficticia"
  ) {
    if (tokens.length === 2) return "Parcela Los Laureles - Sector A";
    const suffix = tokens.slice(2).join(" ");
    return `Parcela Los Laureles - Sector ${suffix.slice(0, 6).toUpperCase()}`;
  }
  return trimmed;
}

export function formatCenterName(name) {
  if (!name || typeof name !== "string") return "";
  const trimmed = name.trim();
  const key = trimmed.toLowerCase();
  if (EXACT_CENTERS.has(key)) return EXACT_CENTERS.get(key);
  return trimmed;
}

export function formatRoleLabel(role, centers = []) {
  if (role === "admin") return ROLE_LABELS.admin;
  if (role === "collector") return ROLE_LABELS.collector;
  const actions = new Set(centers.flatMap((c) => c.actions ?? []));
  if (actions.has("quality:create") || actions.has("quality:close"))
    return "Control de Calidad";
  if (actions.has("intake:receive") || actions.has("lot:consolidate"))
    return "Operador de Acopio";
  if (actions.has("inventory:admit") || actions.has("shipment:dispatch"))
    return "Inventario y Logística";
  if (actions.has("publication:publish")) return "Trazabilidad Pública";
  return ROLE_LABELS[role] ?? role ?? "Usuario";
}

export function shortCode(id) {
  if (!id || typeof id !== "string") return "";
  return id.length > 13 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

export function matchesSearch(query, fields) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return fields.some(
    (value) =>
      value !== null &&
      value !== undefined &&
      String(value).toLowerCase().includes(q),
  );
}
