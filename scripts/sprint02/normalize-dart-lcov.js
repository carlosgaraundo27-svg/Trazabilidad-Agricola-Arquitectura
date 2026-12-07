import { execFileSync } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PREFIX = "clients/android_b/";

export function summarizeLcov(lcov) {
  let files = 0;
  let lf = 0;
  let lh = 0;
  for (const line of lcov.split(/\r?\n/)) {
    if (line.startsWith("SF:")) files += 1;
    else if (line.startsWith("LF:")) lf += Number(line.slice(3));
    else if (line.startsWith("LH:")) lh += Number(line.slice(3));
  }
  return { files, lf, lh };
}

export async function normalizeDartLcovContent(raw, repoRoot = process.cwd()) {
  const before = summarizeLcov(raw);
  if (before.files === 0 || before.lf === 0 || before.lh === 0) {
    throw new Error("Dart LCOV vacío o sin líneas cubiertas");
  }

  const normalizedLines = [];
  const resolvedFiles = [];

  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith("SF:")) {
      normalizedLines.push(line);
      continue;
    }
    const rel = line.slice(3).replaceAll("\\", "/");
    const repoPath = rel.startsWith(PREFIX) ? rel : `${PREFIX}${rel}`;
    await access(path.resolve(repoRoot, repoPath));
    resolvedFiles.push(repoPath);
    normalizedLines.push(`SF:${repoPath}`);
  }

  const normalized = normalizedLines.join("\n");
  const after = summarizeLcov(normalized);
  if (
    before.files !== after.files ||
    before.lf !== after.lf ||
    before.lh !== after.lh
  ) {
    throw new Error("Normalización alteró conteos LCOV");
  }

  return { normalized, resolvedFiles, summary: after };
}

export async function normalizeDartLcovFile({
  inputPath = path.resolve("clients/android_b/coverage/lcov.info"),
  outputDir = path.resolve("coverage/dart"),
  repoRoot = process.cwd(),
  writeSourceSha = true,
} = {}) {
  const raw = await readFile(inputPath, "utf8");
  const { normalized, resolvedFiles, summary } = await normalizeDartLcovContent(
    raw,
    repoRoot,
  );
  const outputPath = path.join(outputDir, "lcov.info");
  await mkdir(outputDir, { recursive: true });
  await writeFile(outputPath, normalized, "utf8");

  if (writeSourceSha) {
    try {
      const sha = execFileSync("git", ["rev-parse", "HEAD"], {
        cwd: repoRoot,
        encoding: "utf8",
      }).trim();
      await writeFile(
        path.join(outputDir, "source-sha.txt"),
        `${sha}\n`,
        "utf8",
      );
    } catch {
      // Optional outside git checkout; CI writes source-sha.txt explicitly too.
    }
  }

  const pct = ((100 * summary.lh) / summary.lf).toFixed(2);
  return {
    output: path.relative(repoRoot, outputPath).replaceAll("\\", "/"),
    files: summary.files,
    linesFound: summary.lf,
    linesHit: summary.lh,
    coveragePct: Number(pct),
    samplePaths: resolvedFiles.slice(0, 5),
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const result = await normalizeDartLcovFile();
  console.log(JSON.stringify(result));
}
