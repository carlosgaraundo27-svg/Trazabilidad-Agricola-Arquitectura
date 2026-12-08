import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const MIGRATION_NAME_REGEX = /^\d{3}_[a-z][a-z0-9_]*\.(up|down)\.sql$/;
const TICKET_REGEX = /^(?:ADR|PR|ISSUE|TICKET|CHG)-[A-Za-z0-9._-]+$/i;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const PLACEHOLDER_REGEX =
  /^(?:tbd|todo|none|n\/a|pending|placeholder|reemplazar.*)$/i;

// Patrones heurísticos de operaciones fase CONTRACT (destructivas o incompatibles con N-1).
// Limitación conocida: el análisis estático no detecta cambios semánticos en triggers,
// funciones PL/pgSQL o permisos; la revisión arquitectónica manual sigue siendo obligatoria.
const DESTRUCTIVE_PATTERNS = [
  { name: "DROP TABLE", test: (stmt) => /\bDROP\s+TABLE\b/i.test(stmt) },
  { name: "DROP COLUMN", test: (stmt) => /\bDROP\s+COLUMN\b/i.test(stmt) },
  {
    name: "DROP CONSTRAINT",
    test: (stmt) => /\bDROP\s+CONSTRAINT\b/i.test(stmt),
  },
  { name: "RENAME COLUMN", test: (stmt) => /\bRENAME\s+COLUMN\b/i.test(stmt) },
  {
    name: "RENAME TABLE",
    test: (stmt) => /\bRENAME\s+(?:TABLE|TO)\b/i.test(stmt),
  },
  {
    name: "ALTER COLUMN TYPE",
    test: (stmt) => /\bALTER\s+COLUMN\b/i.test(stmt) && /\bTYPE\b/i.test(stmt),
  },
  {
    name: "SET NOT NULL",
    test: (stmt) => /\bSET\s+NOT\s+NULL\b/i.test(stmt),
  },
  { name: "TRUNCATE", test: (stmt) => /^\s*TRUNCATE\b/i.test(stmt) },
];

function isValidIsoDate(raw) {
  const match = ISO_DATE_REGEX.exec(raw);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Escáner lineal O(n) que elimina comentarios SQL (-- y /* ... *\/ anidados)
 * y el contenido de literales entre comillas simples ('...'), reduciendo falsos
 * positivos por palabras reservadas en comentarios o textos.
 */
export function stripSqlCommentsAndLiterals(sql) {
  const out = [];
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i];
    const next = i + 1 < n ? sql[i + 1] : "";

    if (ch === "-" && next === "-") {
      i += 2;
      while (i < n && sql[i] !== "\n") i += 1;
      out.push(" ");
      continue;
    }

    if (ch === "/" && next === "*") {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sql[i] === "/" && i + 1 < n && sql[i + 1] === "*") {
          depth += 1;
          i += 2;
        } else if (sql[i] === "*" && i + 1 < n && sql[i + 1] === "/") {
          depth -= 1;
          i += 2;
        } else {
          i += 1;
        }
      }
      out.push(" ");
      continue;
    }

    if (ch === "'") {
      i += 1;
      while (i < n) {
        if (sql[i] === "'") {
          if (i + 1 < n && sql[i + 1] === "'") {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      out.push("''");
      continue;
    }

    out.push(ch);
    i += 1;
  }

  return out.join("");
}

/**
 * Valida el marcador explícito de autorización CONTRACT:
 *   -- contract-approved: ticket=ADR-015 | approver=arquitectura | date=2026-12-08 | backup-verified=sha256:...
 */
export function parseContractApproval(sql) {
  const lines = sql.split(/\r?\n/);
  const markerLine = lines.find((line) =>
    /^\s*--\s*contract-approved\s*:/i.test(line),
  );
  if (!markerLine) {
    return { present: false, valid: false, errors: [] };
  }

  const payload = markerLine
    .replace(/^\s*--\s*contract-approved\s*:/i, "")
    .trim();
  const fields = new Map();
  for (const segment of payload.split("|")) {
    const eqIndex = segment.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = segment.slice(0, eqIndex).trim().toLowerCase();
    const value = segment.slice(eqIndex + 1).trim();
    if (key) fields.set(key, value);
  }

  const errors = [];
  const ticket = fields.get("ticket") || "";
  const approver = fields.get("approver") || "";
  const date = fields.get("date") || "";
  const backup = fields.get("backup-verified") || "";

  if (!TICKET_REGEX.test(ticket)) {
    errors.push(
      "campo 'ticket' inválido o ausente (esperado ADR-NNN, PR-NNN, ISSUE-NNN o TICKET-NNN)",
    );
  }
  if (approver.length < 3 || PLACEHOLDER_REGEX.test(approver)) {
    errors.push("campo 'approver' inválido, vacío o marcador provisional");
  }
  if (!isValidIsoDate(date)) {
    errors.push("campo 'date' inválido o ausente (esperado YYYY-MM-DD real)");
  }
  if (backup.length < 3 || PLACEHOLDER_REGEX.test(backup)) {
    errors.push(
      "campo 'backup-verified' inválido, vacío o marcador provisional",
    );
  }

  return {
    present: true,
    valid: errors.length === 0,
    errors,
    metadata: { ticket, approver, date, backupVerified: backup },
  };
}

export function analyzeMigrationSql(filename, sql) {
  const baseName = path.basename(filename);
  const validName = MIGRATION_NAME_REGEX.test(baseName);
  const stripped = stripSqlCommentsAndLiterals(sql);
  const statements = stripped
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  const empty = statements.length === 0;
  const findings = empty
    ? []
    : DESTRUCTIVE_PATTERNS.filter((p) =>
        statements.some((stmt) => p.test(stmt)),
      ).map((p) => p.name);
  const approval = parseContractApproval(sql);

  const violations = [];
  if (!validName) {
    violations.push(
      `Nombre de archivo no conforme con NNN_nombre.(up|down).sql: ${baseName}`,
    );
  }
  if (empty) {
    violations.push(
      "Archivo de migración vacío o sin sentencias SQL ejecutables.",
    );
  }
  if (findings.length > 0) {
    if (!approval.present) {
      violations.push(
        `Operación CONTRACT no autorizada (${findings.join(", ")}). Requiere aprobación documentada '-- contract-approved: ticket=... | approver=... | date=YYYY-MM-DD | backup-verified=...'`,
      );
    } else if (!approval.valid) {
      violations.push(
        `Marcador '-- contract-approved' incompleto o inválido para (${findings.join(", ")}): ${approval.errors.join("; ")}`,
      );
    }
  } else if (approval.present && !approval.valid) {
    violations.push(
      `Marcador '-- contract-approved' presente pero mal formado: ${approval.errors.join("; ")}`,
    );
  }

  return {
    filename,
    validName,
    empty,
    findings,
    approval,
    contractApproved: approval.valid,
    violations,
    ok: violations.length === 0,
  };
}

/**
 * Parsea la salida estándar de `git diff --name-status` generada por CI o por el invocador
 * sin ejecutar Git desde este validador.
 */
export function parseNameStatus(text) {
  const added = [];
  const modified = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/\t+/);
    const status = parts[0] || "";
    const filePath = parts[parts.length - 1] || "";
    if (!filePath.endsWith(".sql")) continue;
    if (status.startsWith("A")) {
      added.push(filePath);
    } else if (
      status.startsWith("M") ||
      status.startsWith("D") ||
      status.startsWith("R") ||
      status.startsWith("C")
    ) {
      modified.push({ status, filePath });
    }
  }
  return { added, modified };
}

export async function evaluateMigrationPolicy({
  migrationsDir = "migrations",
  addedFiles = [],
  modifiedFiles = [],
  rootDir = process.cwd(),
} = {}) {
  const errors = [];
  const warnings = [];
  const results = [];

  const allEntries = (await readdir(path.resolve(rootDir, migrationsDir)))
    .filter((f) => f.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));

  for (const file of allEntries) {
    if (!MIGRATION_NAME_REGEX.test(file)) {
      errors.push(
        `[${file}] Nombre de migración existente no conforme con NNN_nombre.(up|down).sql`,
      );
    }
  }

  for (const item of modifiedFiles) {
    errors.push(
      `[${item.filePath}] Migración histórica modificada/renombrada/eliminada (${item.status}). Las migraciones integradas son inmutables; cree un archivo secuencial nuevo.`,
    );
  }

  const upFiles = addedFiles.filter((relPath) => relPath.endsWith(".up.sql"));
  const loadedFiles = await Promise.all(
    upFiles.map(async (relPath) => {
      const fullPath = path.resolve(rootDir, relPath);
      const sql = await readFile(fullPath, "utf8");
      return { relPath, sql };
    }),
  );

  for (const { relPath, sql } of loadedFiles) {
    const analysis = analyzeMigrationSql(relPath, sql);
    results.push(analysis);
    if (!analysis.ok) {
      for (const violation of analysis.violations) {
        errors.push(`[${relPath}] ${violation}`);
      }
    } else if (analysis.findings.length > 0 && analysis.contractApproved) {
      warnings.push(
        `[${relPath}] Fase CONTRACT declarada con marcador válido (${analysis.findings.join(", ")}). Confirmar respaldo previo y revisión manual en PR.`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    totalHistoricalFiles: allEntries.length,
    evaluatedAddedUpFiles: loadedFiles.length,
    errors,
    warnings,
    results,
  };
}

export function parseCliArgs(argv) {
  const options = {
    migrationsDir: "migrations",
    statusFile: null,
    addedFiles: [],
    modifiedFiles: [],
  };
  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];
    if (arg === "--migrations-dir" && i + 1 < argv.length) {
      options.migrationsDir = argv[i + 1];
      i += 2;
    } else if (arg === "--status-file" && i + 1 < argv.length) {
      options.statusFile = argv[i + 1];
      i += 2;
    } else if (arg === "--files") {
      i += 1;
      while (i < argv.length && !argv[i].startsWith("--")) {
        options.addedFiles.push(argv[i]);
        i += 1;
      }
    } else if (arg === "--modified" && i + 1 < argv.length) {
      options.modifiedFiles.push({ status: "M", filePath: argv[i + 1] });
      i += 2;
    } else {
      throw new Error(`Argumento no reconocido o incompleto: ${arg}`);
    }
  }
  return options;
}

export async function runCli(argv = process.argv.slice(2), io = console) {
  const opts = parseCliArgs(argv);
  let added = [...opts.addedFiles];
  let modified = [...opts.modifiedFiles];

  if (opts.statusFile) {
    const content = await readFile(path.resolve(opts.statusFile), "utf8");
    const parsed = parseNameStatus(content);
    added = [...added, ...parsed.added];
    modified = [...modified, ...parsed.modified];
  }

  const report = await evaluateMigrationPolicy({
    migrationsDir: opts.migrationsDir,
    addedFiles: added,
    modifiedFiles: modified,
  });

  for (const warn of report.warnings) {
    io.log(`[migrations-policy] AVISO: ${warn}`);
  }
  if (!report.ok) {
    for (const err of report.errors) {
      io.error(`[migrations-policy] ERROR: ${err}`);
    }
    return 1;
  }
  io.log(
    `[migrations-policy] OK: ${report.totalHistoricalFiles} archivos en '${opts.migrationsDir}', ${report.evaluatedAddedUpFiles} migraciones nuevas (.up.sql) evaluadas sin incumplimientos.`,
  );
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const exitCode = await runCli();
  if (exitCode !== 0) process.exit(exitCode);
}
