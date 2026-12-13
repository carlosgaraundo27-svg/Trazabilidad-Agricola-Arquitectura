import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOSTNAME_LABEL = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const FQDN_REGEX = new RegExp(`^${HOSTNAME_LABEL}(?:\\.${HOSTNAME_LABEL})+$`);
const IPV4_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function validateHostname(raw, label = "dominio") {
  if (typeof raw !== "string") {
    throw new Error(`${label} debe ser una cadena no vacía.`);
  }
  const normalized = raw.trim().toLowerCase();
  if (
    !normalized ||
    normalized.length > 253 ||
    IPV4_REGEX.test(normalized) ||
    !FQDN_REGEX.test(normalized)
  ) {
    throw new Error(`${label} inválido: se requiere un FQDN válido.`);
  }
  const tld = normalized.slice(normalized.lastIndexOf(".") + 1);
  if (/^\d+$/.test(tld) || tld === "local" || tld === "localhost") {
    throw new Error(`${label} inválido: TLD no permitido (${tld}).`);
  }
  return normalized;
}

export function validateCanonicalDomain(raw) {
  const domain = validateHostname(raw, "CANONICAL_DOMAIN");
  if (domain.startsWith("www.")) {
    throw new Error(
      "CANONICAL_DOMAIN debe ser el dominio canónico sin prefijo www.",
    );
  }
  return domain;
}

export function resolveWwwDomain(canonicalDomain, rawWww) {
  const canonical = validateCanonicalDomain(canonicalDomain);
  if (rawWww === undefined || rawWww === null || String(rawWww).trim() === "") {
    return `www.${canonical}`;
  }
  const www = validateHostname(rawWww, "WWW_DOMAIN");
  if (www === canonical) {
    throw new Error("WWW_DOMAIN no puede ser igual a CANONICAL_DOMAIN.");
  }
  return www;
}

export function renderNginxTlsConfig(
  template,
  { canonicalDomain, wwwDomain } = {},
) {
  if (typeof template !== "string" || !template.trim()) {
    throw new Error("La plantilla Nginx TLS está vacía.");
  }
  const canonical = validateCanonicalDomain(canonicalDomain);
  const www = resolveWwwDomain(canonical, wwwDomain);

  if (
    !template.includes("{{CANONICAL_DOMAIN}}") ||
    !template.includes("{{WWW_DOMAIN}}")
  ) {
    throw new Error(
      "La plantilla Nginx TLS debe declarar {{CANONICAL_DOMAIN}} y {{WWW_DOMAIN}}.",
    );
  }

  const rendered = template
    .replaceAll("{{CANONICAL_DOMAIN}}", canonical)
    .replaceAll("{{WWW_DOMAIN}}", www);

  if (/\{\{[A-Z0-9_]+\}\}|<TU_DOMINIO>/.test(rendered)) {
    throw new Error("Quedaron placeholders sin sustituir en Nginx TLS.");
  }
  if (/return\s+30[1278]\s+[^;]*\$host\b/i.test(rendered)) {
    throw new Error(
      "Configuración insegura: prohibido usar $host en redirecciones HTTP/HTTPS.",
    );
  }
  return rendered;
}

export async function renderNginxTlsFile({
  templatePath = "deploy/nginx-tls.conf.template",
  outputPath,
  canonicalDomain,
  wwwDomain,
}) {
  if (!outputPath || typeof outputPath !== "string") {
    throw new Error(
      "outputPath es obligatorio para escribir la configuración.",
    );
  }
  const template = await readFile(templatePath, "utf8");
  const rendered = renderNginxTlsConfig(template, {
    canonicalDomain,
    wwwDomain,
  });
  await mkdir(path.dirname(path.resolve(outputPath)), { recursive: true });
  await writeFile(outputPath, rendered, "utf8");
  return {
    canonicalDomain: validateCanonicalDomain(canonicalDomain),
    wwwDomain: resolveWwwDomain(canonicalDomain, wwwDomain),
    outputPath,
  };
}

export function parseCliArgs(argv) {
  const args = {
    templatePath: "deploy/nginx-tls.conf.template",
    outputPath: "",
    canonicalDomain: "",
    wwwDomain: "",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === "--template" && next) {
      args.templatePath = next;
      i += 1;
    } else if (flag === "--output" && next) {
      args.outputPath = next;
      i += 1;
    } else if (flag === "--canonical" && next) {
      args.canonicalDomain = next;
      i += 1;
    } else if (flag === "--www" && next) {
      args.wwwDomain = next;
      i += 1;
    } else {
      throw new Error(`Argumento no reconocido o incompleto: ${flag}`);
    }
  }
  return args;
}

const isDirectExecution =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const parsed = parseCliArgs(process.argv.slice(2));
  const result = await renderNginxTlsFile(parsed);
  console.log(
    `OK: Nginx TLS renderizado para ${result.canonicalDomain} (www: ${result.wwwDomain}) -> ${result.outputPath}`,
  );
}
