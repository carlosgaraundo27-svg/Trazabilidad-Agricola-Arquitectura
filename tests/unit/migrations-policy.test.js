import { test } from "node:test";
import assert from "node:assert/strict";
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

test("Expand válida: nueva tabla con trigger BEFORE TRUNCATE y nueva columna compatible", () => {
  const newTable = analyzeMigrationSql(
    "migrations/009_field_notes.up.sql",
    `-- statement
CREATE TABLE harvest.field_notes (
  id uuid PRIMARY KEY,
  note text NOT NULL
);
-- statement
CREATE TRIGGER field_notes_no_truncate BEFORE TRUNCATE ON harvest.field_notes
  FOR EACH STATEMENT EXECUTE FUNCTION intake.forbid_mutation();`,
  );
  assert.equal(newTable.ok, true);
  assert.deepEqual(newTable.findings, []);

  const newColumn = analyzeMigrationSql(
    "migrations/010_add_reference.up.sql",
    "ALTER TABLE harvest.pre_lots ADD COLUMN external_ref text NULL;",
  );
  assert.equal(newColumn.ok, true);
  assert.deepEqual(newColumn.findings, []);
});

test("Operaciones destructivas CONTRACT sin autorización son rechazadas con diagnóstico claro", () => {
  const cases = [
    ["DROP TABLE", "DROP TABLE harvest.old_tmp;"],
    ["DROP COLUMN", "ALTER TABLE harvest.pre_lots DROP COLUMN legacy_code;"],
    [
      "DROP CONSTRAINT",
      "ALTER TABLE access.center_grants DROP CONSTRAINT old_check;",
    ],
    [
      "RENAME COLUMN",
      "ALTER TABLE harvest.pre_lots RENAME COLUMN code TO lot_code;",
    ],
    ["RENAME TABLE", "ALTER TABLE harvest.pre_lots RENAME TO pre_lots_v2;"],
    [
      "ALTER COLUMN TYPE",
      "ALTER TABLE harvest.pre_lots ALTER COLUMN quantity TYPE integer;",
    ],
    [
      "SET NOT NULL",
      "ALTER TABLE harvest.pre_lots ALTER COLUMN external_ref SET NOT NULL;",
    ],
    ["TRUNCATE", "TRUNCATE TABLE harvest.pre_lots;"],
  ];

  for (const [expectedFinding, sql] of cases) {
    const result = analyzeMigrationSql("migrations/011_contract.up.sql", sql);
    assert.equal(result.ok, false, `Debe rechazar ${expectedFinding}`);
    assert.ok(result.findings.includes(expectedFinding));
    assert.match(result.violations[0], /Operación CONTRACT no autorizada/);
  }
});

test("Marcador CONTRACT válido, inválido y con evidencia incompleta", () => {
  const invalidMarker = analyzeMigrationSql(
    "migrations/011_drop.up.sql",
    "-- contract-approved: aprobar porque si\nALTER TABLE harvest.pre_lots DROP COLUMN legacy;",
  );
  assert.equal(invalidMarker.ok, false);
  assert.equal(invalidMarker.approval.present, true);
  assert.equal(invalidMarker.approval.valid, false);
  assert.match(invalidMarker.violations[0], /incompleto o inválido/);

  const incompleteEvidence = analyzeMigrationSql(
    "migrations/011_drop.up.sql",
    "-- contract-approved: ticket=ADR-015 | approver=TBD | date=2026-02-30 | backup-verified=none\nDROP TABLE harvest.legacy;",
  );
  assert.equal(incompleteEvidence.ok, false);
  assert.equal(incompleteEvidence.approval.errors.length, 3);

  const validContract = analyzeMigrationSql(
    "migrations/011_drop.up.sql",
    "-- contract-approved: ticket=ADR-015 | approver=arquitectura | date=2026-12-08 | backup-verified=sha256:9f86d081\nALTER TABLE harvest.pre_lots DROP COLUMN legacy;",
  );
  assert.equal(validContract.ok, true);
  assert.equal(validContract.contractApproved, true);
  assert.deepEqual(validContract.findings, ["DROP COLUMN"]);
  assert.equal(validContract.approval.metadata.ticket, "ADR-015");

  const malformedOnExpand = parseContractApproval(
    "-- contract-approved: ticket=BAD",
  );
  assert.equal(malformedOnExpand.present, true);
  assert.equal(malformedOnExpand.valid, false);
  const expandWithBadMarker = analyzeMigrationSql(
    "migrations/012_expand.up.sql",
    "-- contract-approved: ticket=BAD\nALTER TABLE harvest.pre_lots ADD COLUMN notes text;",
  );
  assert.equal(expandWithBadMarker.ok, false);
});

test("Comentarios y literales de texto con palabras reservadas no generan falsos positivos", () => {
  const sql = `
-- Nunca ejecutar DROP TABLE ni TRUNCATE ni SET NOT NULL en esta migración EXPAND.
/* Comentario de bloque /* anidado con RENAME COLUMN y DROP COLUMN */ seguro */
CREATE TABLE harvest.audit_notes (
  id uuid PRIMARY KEY,
  warning text NOT NULL DEFAULT 'No usar DROP TABLE, DROP COLUMN ni ''SET NOT NULL'' en Expand'
);`;
  const stripped = stripSqlCommentsAndLiterals(sql);
  assert.doesNotMatch(stripped, /DROP\s+TABLE/i);
  assert.doesNotMatch(stripped, /SET\s+NOT\s+NULL/i);

  const result = analyzeMigrationSql("migrations/012_comments.up.sql", sql);
  assert.equal(result.ok, true);
  assert.deepEqual(result.findings, []);
});

test("Archivo vacío o nombre inválido falla cerrado", () => {
  const emptySql = analyzeMigrationSql(
    "migrations/013_empty.up.sql",
    "-- solo comentario\n/* nada ejecutable */\n   ",
  );
  assert.equal(emptySql.ok, false);
  assert.equal(emptySql.empty, true);
  assert.match(emptySql.violations[0], /vacío/);

  const badName = analyzeMigrationSql(
    "migrations/bad-name.sql",
    "CREATE TABLE harvest.ok (id uuid PRIMARY KEY);",
  );
  assert.equal(badName.ok, false);
  assert.equal(badName.validName, false);
});

test("evaluateMigrationPolicy y runCli respetan históricos sin cambios y bloquean alteraciones históricas", async () => {
  const parsed = parseNameStatus(
    "A\tmigrations/009_notes.up.sql\nM\tmigrations/001_initial.up.sql\nD\tmigrations/002_intake.down.sql\nR100\tmigrations/003_quality.up.sql\tmigrations/003_renamed.up.sql\nM\tREADME.md\n",
  );
  assert.deepEqual(parsed.added, ["migrations/009_notes.up.sql"]);
  assert.equal(parsed.modified.length, 3);

  const dir = mkdtempSync(path.join(tmpdir(), "traza-mig-policy-"));
  const logs = [];
  const errs = [];
  const io = {
    log: (m) => logs.push(m),
    error: (m) => errs.push(m),
  };
  try {
    const migDir = path.join(dir, "migrations");
    mkdirSync(migDir, { recursive: true });
    // Histórica con DROP CONSTRAINT no modificada -> NO debe fallar si no está en added/modified
    writeFileSync(
      path.join(migDir, "003_quality.up.sql"),
      "ALTER TABLE access.center_grants DROP CONSTRAINT old_check;",
      "utf8",
    );
    writeFileSync(
      path.join(migDir, "009_expand.up.sql"),
      "ALTER TABLE harvest.pre_lots ADD COLUMN notes text;",
      "utf8",
    );
    writeFileSync(
      path.join(migDir, "010_contract_bad.up.sql"),
      "DROP TABLE harvest.legacy;",
      "utf8",
    );

    const noChanges = await evaluateMigrationPolicy({
      rootDir: dir,
      migrationsDir: "migrations",
      addedFiles: [],
      modifiedFiles: [],
    });
    assert.equal(noChanges.ok, true);
    assert.equal(noChanges.evaluatedAddedUpFiles, 0);

    const validAdded = await evaluateMigrationPolicy({
      rootDir: dir,
      migrationsDir: "migrations",
      addedFiles: ["migrations/009_expand.up.sql"],
      modifiedFiles: [],
    });
    assert.equal(validAdded.ok, true);
    assert.equal(validAdded.evaluatedAddedUpFiles, 1);

    const modifiedHistorical = await evaluateMigrationPolicy({
      rootDir: dir,
      migrationsDir: "migrations",
      addedFiles: [],
      modifiedFiles: [
        { status: "M", filePath: "migrations/003_quality.up.sql" },
      ],
    });
    assert.equal(modifiedHistorical.ok, false);
    assert.match(modifiedHistorical.errors[0], /inmutables/);

    const badAdded = await evaluateMigrationPolicy({
      rootDir: dir,
      migrationsDir: "migrations",
      addedFiles: ["migrations/010_contract_bad.up.sql"],
      modifiedFiles: [],
    });
    assert.equal(badAdded.ok, false);

    const statusFile = path.join(dir, "status.txt");
    writeFileSync(statusFile, "", "utf8");
    const okCode = await runCli(
      ["--migrations-dir", migDir, "--status-file", statusFile],
      io,
    );
    assert.equal(okCode, 0);

    assert.throws(() => parseCliArgs(["--unknown"]), /Argumento no reconocido/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
