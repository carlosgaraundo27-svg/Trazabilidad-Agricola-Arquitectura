import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import {
  normalizeDartLcovContent,
  normalizeDartLcovFile,
  summarizeLcov,
} from "../../scripts/sprint02/normalize-dart-lcov.js";

test("normalize-dart-lcov normaliza prefijos SF hacia la raíz conservando métricas exactas y falla cerrado", async () => {
  const raw = [
    "SF:lib\\capture_clock.dart",
    "DA:1,1",
    "DA:2,1",
    "LF:2",
    "LH:2",
    "end_of_record",
    "SF:clients/android_b/lib/session.dart",
    "DA:1,1",
    "LF:1",
    "LH:1",
    "end_of_record",
  ].join("\n");

  assert.deepEqual(summarizeLcov(raw), { files: 2, lf: 3, lh: 3 });

  const { normalized, resolvedFiles, summary } = await normalizeDartLcovContent(
    raw,
    process.cwd(),
  );
  assert.deepEqual(resolvedFiles, [
    "clients/android_b/lib/capture_clock.dart",
    "clients/android_b/lib/session.dart",
  ]);
  assert.deepEqual(summary, { files: 2, lf: 3, lh: 3 });
  assert.match(normalized, /SF:clients\/android_b\/lib\/capture_clock\.dart/);
  assert.match(normalized, /SF:clients\/android_b\/lib\/session\.dart/);

  await assert.rejects(
    normalizeDartLcovContent("SF:lib/capture_clock.dart\nLF:0\nLH:0\n"),
    /Dart LCOV vacío/,
  );
  await assert.rejects(
    normalizeDartLcovContent("SF:lib/no_existe_archivo.dart\nLF:1\nLH:1\n"),
  );

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "traza-dart-lcov-"));
  const originalPath = process.env.PATH;
  try {
    const inputPath = path.join(tmpDir, "raw.info");
    const outputDir = path.join(tmpDir, "out");
    await writeFile(inputPath, raw, "utf8");
    process.env.PATH = "";
    const result = await normalizeDartLcovFile({
      inputPath,
      outputDir,
      repoRoot: process.cwd(),
    });
    assert.equal(result.files, 2);
    assert.equal(result.linesFound, 3);
    assert.equal(result.linesHit, 3);
    assert.equal(result.coveragePct, 100);
    const written = await readFile(path.join(outputDir, "lcov.info"), "utf8");
    assert.match(written, /SF:clients\/android_b\/lib\/capture_clock\.dart/);
    const generatedFiles = await readdir(outputDir);
    assert.deepEqual(generatedFiles, ["lcov.info"]);
  } finally {
    process.env.PATH = originalPath;
    await rm(tmpDir, { recursive: true, force: true });
  }
});
