import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { appendFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DOCKER_BIN = "/usr/bin/docker";
const CONTAINER_NAME = "sprint02-jest-pg";
const HOST_PORT = "55442";
const PG_USER = "test";
const PRIMARY_DB = "jest_business";
const SECONDARY_DB = "jest_http";
const MAX_ATTEMPTS = 60;
const RETRY_DELAY_MS = 1000;
const READY_TIMEOUT_SECONDS = "2";
const RESTRICTED_PATH = "/usr/bin:/bin";

function toText(value) {
  if (typeof value === "string") return value;
  if (Buffer.isBuffer(value)) return value.toString("utf8");
  return "";
}

export function sanitizeDiagnostic(error, secret = "") {
  const parts = [];
  if (error && typeof error === "object") {
    const stderr = toText(error.stderr);
    const stdout = toText(error.stdout);
    if (stderr.trim()) parts.push(stderr.trim());
    else if (stdout.trim()) parts.push(stdout.trim());
    else if (typeof error.message === "string" && error.message.trim()) {
      parts.push(error.message.trim());
    }
  } else if (error != null) {
    parts.push(String(error).trim());
  }
  let text =
    parts.join(" | ").replace(/\s+/g, " ").trim() || "error sin salida";
  if (secret) {
    text = text.replaceAll(secret, "[REDACTED]");
  }
  text = text.replace(/postgres:\/\/[^@\s]+@/gi, "postgres://[REDACTED]@");
  return text.slice(0, 400);
}

function runDocker(execFn, args, env, secret, actionLabel) {
  try {
    return execFn(DOCKER_BIN, args, {
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    throw new Error(`${actionLabel}: ${sanitizeDiagnostic(error, secret)}`);
  }
}

export async function waitForPostgresReady({
  execFn = execFileSync,
  sleepFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  env = { ...process.env, PATH: RESTRICTED_PATH },
  containerName = CONTAINER_NAME,
  user = PG_USER,
  database = PRIMARY_DB,
  maxAttempts = MAX_ATTEMPTS,
  delayMs = RETRY_DELAY_MS,
  timeoutSeconds = READY_TIMEOUT_SECONDS,
  secret = "",
} = {}) {
  const probeOnce = () => {
    runDocker(
      execFn,
      [
        "exec",
        containerName,
        "pg_isready",
        "-h",
        "127.0.0.1",
        "-p",
        "5432",
        "-U",
        user,
        "-d",
        database,
        "-t",
        String(timeoutSeconds),
      ],
      env,
      secret,
      "pg_isready TCP falló",
    );
    const out = runDocker(
      execFn,
      [
        "exec",
        containerName,
        "psql",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        user,
        "-d",
        database,
        "-Atqc",
        "SELECT 1",
      ],
      env,
      secret,
      "SELECT 1 falló",
    );
    if (String(out ?? "").trim() !== "1") {
      throw new Error(
        `SELECT 1 devolvió respuesta inesperada: ${sanitizeDiagnostic(out, secret)}`,
      );
    }
  };

  const tryAttempt = async (attempt) => {
    try {
      probeOnce();
      return attempt;
    } catch (error) {
      const detail = sanitizeDiagnostic(error, secret);
      if (attempt >= maxAttempts) {
        throw new Error(
          `PostgreSQL Jest no quedó disponible tras ${maxAttempts} intentos: ${detail}`,
        );
      }
      await sleepFn(delayMs);
      return tryAttempt(attempt + 1);
    }
  };

  return tryAttempt(1);
}

export function createAndVerifyDatabase({
  execFn = execFileSync,
  env = { ...process.env, PATH: RESTRICTED_PATH },
  containerName = CONTAINER_NAME,
  user = PG_USER,
  primaryDb = PRIMARY_DB,
  secondaryDb = SECONDARY_DB,
  secret = "",
} = {}) {
  if (!/^[a-z_][a-z0-9_]*$/.test(secondaryDb)) {
    throw new Error(`Nombre de base de datos inválido: ${secondaryDb}`);
  }
  runDocker(
    execFn,
    [
      "exec",
      containerName,
      "psql",
      "-X",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      user,
      "-d",
      primaryDb,
      "-c",
      `CREATE DATABASE ${secondaryDb};`,
    ],
    env,
    secret,
    `CREATE DATABASE ${secondaryDb} falló`,
  );
  const verified = runDocker(
    execFn,
    [
      "exec",
      containerName,
      "psql",
      "-X",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      user,
      "-d",
      primaryDb,
      "-Atqc",
      `SELECT 1 FROM pg_database WHERE datname = '${secondaryDb}';`,
    ],
    env,
    secret,
    `Verificación de existencia de ${secondaryDb} falló`,
  );
  if (String(verified ?? "").trim() !== "1") {
    throw new Error(
      `La base ${secondaryDb} no apareció en pg_database tras su creación`,
    );
  }
}

export async function prepareJestDatabase({
  env = process.env,
  execFn = execFileSync,
  appendFileFn = appendFile,
  sleepFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  logFn = console.log,
  randomBytesFn = randomBytes,
  maxAttempts = MAX_ATTEMPTS,
  delayMs = RETRY_DELAY_MS,
} = {}) {
  if (
    env.GITHUB_ACTIONS !== "true" ||
    env.RUNNER_ENVIRONMENT !== "github-hosted" ||
    !env.GITHUB_ENV
  ) {
    throw new Error(
      "Solo prepara PostgreSQL Jest en un runner GitHub independiente",
    );
  }

  const password = randomBytesFn(32).toString("hex");
  // GitHub oculta el valor antes de que las siguientes etapas impriman su entorno.
  logFn("::add-mask::" + password);

  const dockerRunEnv = {
    ...env,
    POSTGRES_PASSWORD: password,
    PATH: RESTRICTED_PATH,
  };
  const dockerExecEnv = {
    ...env,
    PATH: RESTRICTED_PATH,
  };

  runDocker(
    execFn,
    [
      "run",
      "--detach",
      "--name",
      CONTAINER_NAME,
      "--publish",
      `127.0.0.1:${HOST_PORT}:5432`,
      "--env",
      "POSTGRES_PASSWORD",
      "--env",
      `POSTGRES_USER=${PG_USER}`,
      "--env",
      `POSTGRES_DB=${PRIMARY_DB}`,
      "postgres:18",
    ],
    dockerRunEnv,
    password,
    "Inicio del contenedor PostgreSQL Jest falló",
  );

  await waitForPostgresReady({
    execFn,
    sleepFn,
    env: dockerExecEnv,
    containerName: CONTAINER_NAME,
    user: PG_USER,
    database: PRIMARY_DB,
    maxAttempts,
    delayMs,
    timeoutSeconds: READY_TIMEOUT_SECONDS,
    secret: password,
  });

  createAndVerifyDatabase({
    execFn,
    env: dockerExecEnv,
    containerName: CONTAINER_NAME,
    user: PG_USER,
    primaryDb: PRIMARY_DB,
    secondaryDb: SECONDARY_DB,
    secret: password,
  });

  const url = new URL(
    `postgres://${PG_USER}@127.0.0.1:${HOST_PORT}/${PRIMARY_DB}`,
  );
  url.password = password;
  await appendFileFn(env.GITHUB_ENV, `JEST_DATABASE_URL=${url.href}\n`);
  url.pathname = `/${SECONDARY_DB}`;
  await appendFileFn(env.GITHUB_ENV, `JEST_HTTP_DATABASE_URL=${url.href}\n`);
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  await prepareJestDatabase();
}
