import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import {
  createAndVerifyDatabase,
  prepareJestDatabase,
  sanitizeDiagnostic,
  waitForPostgresReady,
} from "../../scripts/sprint02/prepare-jest-database.js";

test("prepareJestDatabase rechaza ejecución fuera de runner GitHub-hosted", async () => {
  await assert.rejects(
    prepareJestDatabase({ env: {} }),
    /runner GitHub independiente/,
  );
  await assert.rejects(
    prepareJestDatabase({
      env: {
        GITHUB_ACTIONS: "true",
        RUNNER_ENVIRONMENT: "self-hosted",
        GITHUB_ENV: "/tmp/env",
      },
    }),
    /runner GitHub independiente/,
  );
});

test("sanitizeDiagnostic redacta secretos y URLs con credenciales y maneja errores vacíos", () => {
  const secret = "supersecretvalue1234";
  const err = Object.assign(new Error("boom"), {
    stderr: Buffer.from(
      `FATAL: password ${secret} in postgres://test:${secret}@127.0.0.1:55442/db`,
    ),
  });
  const clean = sanitizeDiagnostic(err, secret);
  assert.doesNotMatch(clean, /supersecretvalue1234/);
  assert.match(clean, /\[REDACTED\]/);
  assert.equal(
    sanitizeDiagnostic({ stdout: "  detalle stdout  " }),
    "detalle stdout",
  );
  assert.equal(sanitizeDiagnostic({ message: "solo mensaje" }), "solo mensaje");
  assert.equal(sanitizeDiagnostic("texto plano"), "texto plano");
  assert.equal(sanitizeDiagnostic(null), "error sin salida");
});

test("waitForPostgresReady exige pg_isready TCP (-h 127.0.0.1) y SELECT 1 antes de declarar listo", async () => {
  const calls = [];
  const sleeps = [];
  let step = 0;

  const execFn = (bin, args, opts) => {
    assert.equal(bin, "/usr/bin/docker");
    assert.deepEqual(opts.stdio, ["ignore", "pipe", "pipe"]);
    calls.push(args);
    step += 1;
    if (step === 1) {
      const e = new Error("tcp not listening");
      e.stderr = "127.0.0.1:5432 - no response";
      throw e;
    }
    if (step === 2) return "127.0.0.1:5432 - accepting connections\n";
    if (step === 3) return ""; // SELECT 1 inesperado
    if (step === 4) return "127.0.0.1:5432 - accepting connections\n";
    if (step === 5) return "1\n";
    throw new Error("llamada inesperada");
  };

  const attempts = await waitForPostgresReady({
    execFn,
    sleepFn: async (ms) => {
      sleeps.push(ms);
    },
    maxAttempts: 5,
    delayMs: 250,
  });

  assert.equal(attempts, 3);
  assert.deepEqual(sleeps, [250, 250]);
  assert.ok(calls[0].includes("pg_isready"));
  assert.ok(calls[0].includes("-h"));
  assert.ok(calls[0].includes("127.0.0.1"));
  assert.ok(calls[0].includes("-p"));
  assert.ok(calls[0].includes("5432"));
  assert.ok(calls[2].includes("psql"));
  assert.ok(calls[2].includes("SELECT 1"));
  assert.ok(!calls[2].join(" ").includes("POSTGRES_PASSWORD"));
});

test("waitForPostgresReady falla con diagnóstico sanitizado al agotar reintentos", async () => {
  const secret = "s3cr3t_token_xyz";
  await assert.rejects(
    waitForPostgresReady({
      execFn: () => {
        const e = new Error("failed");
        e.stderr = `connection refused for ${secret}`;
        throw e;
      },
      sleepFn: async () => {},
      maxAttempts: 2,
      delayMs: 1,
      secret,
    }),
    (err) => {
      assert.match(err.message, /tras 2 intentos/);
      assert.match(err.message, /connection refused for \[REDACTED\]/);
      assert.doesNotMatch(err.message, /s3cr3t_token_xyz/);
      return true;
    },
  );
});

test("createAndVerifyDatabase crea jest_http, verifica existencia y rechaza nombres o estado inválido", () => {
  assert.throws(
    () =>
      createAndVerifyDatabase({
        secondaryDb: "bad; DROP TABLE x;",
        execFn: () => "1",
      }),
    /Nombre de base de datos inválido/,
  );

  let count = 0;
  assert.throws(
    () =>
      createAndVerifyDatabase({
        execFn: () => {
          count += 1;
          return count === 1 ? "CREATE DATABASE\n" : "";
        },
      }),
    /no apareció en pg_database/,
  );

  const calls = [];
  createAndVerifyDatabase({
    execFn: (_bin, args) => {
      calls.push(args);
      return calls.length === 1 ? "CREATE DATABASE\n" : "1\n";
    },
  });
  assert.equal(calls.length, 2);
  assert.ok(calls[0].includes("CREATE DATABASE jest_http;"));
  assert.ok(calls[1].some((a) => a.includes("pg_database")));
});

test("prepareJestDatabase ejecuta secuencia completa, enmascara contraseña y escribe GITHUB_ENV", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "traza-prep-pg-"));
  const githubEnv = path.join(tmpDir, "github_env");
  const logs = [];
  const calls = [];
  try {
    await prepareJestDatabase({
      env: {
        GITHUB_ACTIONS: "true",
        RUNNER_ENVIRONMENT: "github-hosted",
        GITHUB_ENV: githubEnv,
      },
      randomBytesFn: () => Buffer.alloc(32, 0xab),
      logFn: (line) => logs.push(line),
      sleepFn: async () => {},
      maxAttempts: 3,
      delayMs: 1,
      execFn: (bin, args, opts) => {
        assert.equal(bin, "/usr/bin/docker");
        assert.equal(opts.env.PATH, "/usr/bin:/bin");
        calls.push({ args, hasPwEnv: Boolean(opts.env.POSTGRES_PASSWORD) });
        if (args[0] === "run") return "container-id\n";
        if (args.includes("pg_isready")) return "accepting connections\n";
        if (args.includes("SELECT 1")) return "1\n";
        if (args.includes("CREATE DATABASE jest_http;"))
          return "CREATE DATABASE\n";
        if (args.some((a) => a.includes("pg_database"))) return "1\n";
        throw new Error(`Unexpected args: ${args.join(" ")}`);
      },
    });

    const expectedPw = "ab".repeat(32);
    assert.deepEqual(logs, [`::add-mask::${expectedPw}`]);
    assert.equal(calls.length, 5);
    assert.equal(calls[0].hasPwEnv, true);
    assert.equal(calls[1].hasPwEnv, false);

    const envFile = await readFile(githubEnv, "utf8");
    assert.match(
      envFile,
      new RegExp(
        `JEST_DATABASE_URL=postgres://test:${expectedPw}@127\\.0\\.0\\.1:55442/jest_business`,
      ),
    );
    assert.match(
      envFile,
      new RegExp(
        `JEST_HTTP_DATABASE_URL=postgres://test:${expectedPw}@127\\.0\\.0\\.1:55442/jest_http`,
      ),
    );
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
