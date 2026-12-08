import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  analyzeMigrationSql,
  evaluateMigrationPolicy,
  parseCliArgs,
  parseContractApproval,
  parseNameStatus,
  runCli,
  stripSqlCommentsAndLiterals,
} from "../../scripts/check-migrations-policy.js";

describe("Fase 33 — Política de migraciones Expand-and-Contract", () => {
  test("acepta migraciones EXPAND (nueva tabla, columna compatible, BEFORE TRUNCATE) e ignora comentarios y literales", () => {
    const sql = `
-- DROP TABLE en comentario de línea no es destructivo
/* DROP COLUMN /* RENAME TABLE */ en bloque anidado */
CREATE TABLE harvest.sync_notes (
  id uuid PRIMARY KEY,
  label text NOT NULL DEFAULT 'Texto con DROP TABLE y ''SET NOT NULL'''
);
CREATE TRIGGER sync_notes_no_truncate BEFORE TRUNCATE ON harvest.sync_notes
  FOR EACH STATEMENT EXECUTE FUNCTION intake.forbid_mutation();`;

    const stripped = stripSqlCommentsAndLiterals(sql);
    expect(stripped).not.toMatch(/DROP\s+TABLE/i);

    const res = analyzeMigrationSql("migrations/009_sync_notes.up.sql", sql);
    expect(res.ok).toBe(true);
    expect(res.findings).toEqual([]);
  });

  test("rechaza operaciones CONTRACT sin autorización, marcadores inválidos y evidencia incompleta", () => {
    const unauthorized = analyzeMigrationSql(
      "migrations/010_drop.up.sql",
      "ALTER TABLE harvest.pre_lots DROP COLUMN old_ref;",
    );
    expect(unauthorized.ok).toBe(false);
    expect(unauthorized.findings).toContain("DROP COLUMN");

    const invalidMarker = analyzeMigrationSql(
      "migrations/010_drop.up.sql",
      "-- contract-approved: ticket=INVALID | approver=TBD | date=2026-02-30 | backup-verified=todo\nDROP TABLE harvest.old_tmp;",
    );
    expect(invalidMarker.ok).toBe(false);
    expect(invalidMarker.approval.valid).toBe(false);
    expect(invalidMarker.approval.errors.length).toBe(4);

    const validContract = analyzeMigrationSql(
      "migrations/010_drop.up.sql",
      "-- contract-approved: ticket=ADR-020 | approver=arquitectura | date=2026-12-08 | backup-verified=sha256:abc123\nTRUNCATE TABLE harvest.old_tmp;",
    );
    expect(validContract.ok).toBe(true);
    expect(validContract.contractApproved).toBe(true);

    expect(parseContractApproval("SELECT 1;").present).toBe(false);
  });

  test("rechaza archivos vacíos, nombres inválidos y modificación de históricos", async () => {
    expect(
      analyzeMigrationSql("migrations/011_empty.up.sql", "-- solo comentario")
        .ok,
    ).toBe(false);
    expect(
      analyzeMigrationSql("migrations/InvalidName.sql", "SELECT 1;").ok,
    ).toBe(false);

    const parsed = parseNameStatus(
      "A\tmigrations/009_ok.up.sql\nM\tmigrations/001_initial.up.sql\n",
    );
    expect(parsed.added).toEqual(["migrations/009_ok.up.sql"]);
    expect(parsed.modified).toHaveLength(1);

    const dir = mkdtempSync(path.join(tmpdir(), "traza-jest-mig-"));
    try {
      const migDir = path.join(dir, "migrations");
      mkdirSync(migDir, { recursive: true });
      writeFileSync(
        path.join(migDir, "001_initial.up.sql"),
        "CREATE TABLE public.ok(id int);",
        "utf8",
      );
      writeFileSync(
        path.join(migDir, "009_ok.up.sql"),
        "ALTER TABLE public.ok ADD COLUMN note text;",
        "utf8",
      );
      writeFileSync(
        path.join(migDir, "010_contract.up.sql"),
        "-- contract-approved: ticket=PR-99 | approver=devsecops | date=2026-12-08 | backup-verified=sha256:1234\nDROP TABLE public.old_t;",
        "utf8",
      );

      const okReport = await evaluateMigrationPolicy({
        rootDir: dir,
        migrationsDir: "migrations",
        addedFiles: [
          "migrations/009_ok.up.sql",
          "migrations/010_contract.up.sql",
        ],
      });
      expect(okReport.ok).toBe(true);
      expect(okReport.warnings).toHaveLength(1);

      const badMod = await evaluateMigrationPolicy({
        rootDir: dir,
        migrationsDir: "migrations",
        modifiedFiles: [
          { status: "M", filePath: "migrations/001_initial.up.sql" },
        ],
      });
      expect(badMod.ok).toBe(false);

      const statusFile = path.join(dir, "changes.txt");
      writeFileSync(statusFile, "M\tmigrations/001_initial.up.sql\n", "utf8");
      const errs = [];
      const code = await runCli(
        ["--migrations-dir", migDir, "--status-file", statusFile],
        { log: () => {}, error: (m) => errs.push(m) },
      );
      expect(code).toBe(1);
      expect(errs.length).toBeGreaterThan(0);

      expect(parseCliArgs(["--files", "a.sql", "--modified", "b.sql"])).toEqual(
        {
          migrationsDir: "migrations",
          statusFile: null,
          addedFiles: ["a.sql"],
          modifiedFiles: [{ status: "M", filePath: "b.sql" }],
        },
      );
      expect(() => parseCliArgs(["--bad-flag"])).toThrow(
        /Argumento no reconocido/,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
