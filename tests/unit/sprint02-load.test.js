import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(
  new URL("../../scripts/sprint02/qr-load.js", import.meta.url),
  "utf8",
)
  .replace(/^import .* from "k6[^"]*";\r?\n/gm, "")
  .replace("export const options", "const options")
  .replace("export default function qrRequest", "function qrRequest")
  .replace("export function handleSummary", "function handleSummary");

function load(overrides = {}, response = { status: 429 }) {
  const metrics = {};
  const calls = [],
    sleeps = [];
  class Metric {
    constructor(name) {
      this.name = name;
      metrics[name] = [];
    }
    add(value) {
      metrics[this.name].push(value);
    }
  }
  const context = {
    __ENV: {
      SPRINT02_INDEPENDENT_HOST: "true",
      SPRINT02_BASE_URL: "http://127.0.0.1:3302",
      SPRINT02_SOURCE_SHA: "a".repeat(40),
      SPRINT02_PUBLIC_ID: "11111111-1111-4111-8111-111111111111",
      ...overrides,
    },
    Rate: Metric,
    Trend: Metric,
    http: {
      get: (url, options) => {
        calls.push({ url, options });
        return response;
      },
    },
    check: () => {},
    sleep: (seconds) => sleeps.push(seconds),
    __VU: 1,
    __ITER: 0,
  };
  const result = runInNewContext(
    source + "\n({options,qrRequest,handleSummary});",
    context,
    {
      timeout: 1000,
    },
  );
  return { ...result, metrics, calls, sleeps, context };
}

test("k6 solo admite etapas definidas y host/puerto independientes, sin abrir red", () => {
  for (const SPRINT02_STAGE of ["invalid", "toString", "constructor"])
    assert.throws(() => load({ SPRINT02_STAGE }));
  assert.throws(() => load({ SPRINT02_INDEPENDENT_HOST: "false" }));
  assert.throws(() => load({ SPRINT02_BASE_URL: "https://127.0.0.1:3043" }));
});

test("capacidad es otro perfil: cinco segundos por origen y p99 visible, sin cambiar abuso", () => {
  const first = "11111111-1111-4111-8111-111111111111",
    second = "22222222-2222-4222-8222-222222222222";
  const run = load({
    SPRINT02_TRAFFIC_PROFILE: "capacity",
    SPRINT02_STAGE: "100",
    SPRINT02_PUBLIC_IDS: JSON.stringify([first, second]),
  });
  const { options } = run;
  assert.equal(options.scenarios.qr.stages[1].duration, "60s");
  assert.ok(options.summaryTrendStats.includes("p(99)"));
  assert.throws(() => load({ SPRINT02_TRAFFIC_PROFILE: "bypass" }));
  run.qrRequest();
  run.context.__ITER = 1;
  run.qrRequest();
  assert.deepEqual(run.sleeps, [5, 5]);
  assert.ok(run.calls[0].url.endsWith(first));
  assert.ok(run.calls[1].url.endsWith(second));
  assert.equal(run.calls[0].options.headers["X-Forwarded-For"], undefined);
  assert.equal(run.calls[0].options.headers["X-Sprint02-VU"], "1");
});

test("k6 define progresión a 2000 y meseta de 100 VU durante 10 minutos", () => {
  for (const [stage, target] of Object.entries({
    smoke: 1,
    10: 10,
    50: 50,
    100: 100,
    250: 250,
    500: 500,
    1000: 1000,
    2000: 2000,
  })) {
    const { options } = load({ SPRINT02_STAGE: stage });
    const stages = options.scenarios.qr.stages;
    assert.equal(stages[0].target, target);
    assert.equal(
      stages[1].duration,
      stage === "100" ? "10m" : ({ smoke: "10s" }[stage] ?? "2m"),
    );
    assert.equal(stages.at(-1).target, 0);
  }
});

test("k6 registra 429 separado y no lo incorpora a éxito ni latencia exitosa", () => {
  const { qrRequest, metrics } = load();
  qrRequest();
  assert.deepEqual(metrics.qr_429, [true]);
  assert.deepEqual(metrics.qr_correct, [false]);
  assert.deepEqual(metrics.qr_5xx, [false]);
  assert.deepEqual(metrics.qr_success_ms, []);
});

test("k6 valida DTO público y no convierte una propiedad privada en éxito", () => {
  const dto = {
    lotCode: "VV-DEMO-001",
    stages: [
      { stage: "harvest", date: "2026-01-02", description: "Ficticio" },
      { stage: "consolidation", date: "2026-01-03", description: "Ficticio" },
    ],
  };
  for (const privateField of [false, true]) {
    const response = {
      status: 200,
      timings: { duration: 3 },
      json: () => (privateField ? { ...dto, privateNote: "privado" } : dto),
    };
    const { qrRequest, metrics } = load({}, response);
    qrRequest();
    assert.deepEqual(metrics.qr_correct, [!privateField]);
    assert.deepEqual(metrics.qr_success_ms, privateField ? [] : [3]);
  }
});

test("perfil eq01 configura 100 VU, meseta exacta de 10m, 100 IDs y métricas de transporte/200", () => {
  const ids100 = Array.from(
    { length: 100 },
    (_, i) => `11111111-1111-4111-8111-${String(i).padStart(12, "0")}`,
  );
  assert.throws(
    () =>
      load({
        SPRINT02_TRAFFIC_PROFILE: "eq01",
        SPRINT02_STAGE: "50",
        SPRINT02_PUBLIC_IDS: JSON.stringify(ids100),
      }),
    /etapa 100 VU/,
  );
  assert.throws(
    () =>
      load({
        SPRINT02_TRAFFIC_PROFILE: "eq01",
        SPRINT02_STAGE: "100",
        SPRINT02_PUBLIC_IDS: JSON.stringify(ids100.slice(0, 99)),
      }),
    /al menos 100 identificadores/,
  );

  const run = load(
    {
      SPRINT02_TRAFFIC_PROFILE: "eq01",
      SPRINT02_STAGE: "100",
      SPRINT02_PUBLIC_IDS: JSON.stringify(ids100),
    },
    { status: 0 },
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(run.options.scenarios.qr.stages)),
    [
      { duration: "30s", target: 100 },
      { duration: "10m", target: 100 },
      { duration: "15s", target: 0 },
      { duration: "5s", target: 0 },
    ],
  );
  assert.ok(run.options.summaryTrendStats.includes("p(50)"));
  assert.ok(run.options.summaryTrendStats.includes("p(95)"));
  assert.ok(run.options.summaryTrendStats.includes("p(99)"));

  run.qrRequest();
  assert.deepEqual(run.sleeps, [5]);
  assert.deepEqual(run.metrics.qr_transport_errors, [true]);
  assert.deepEqual(run.metrics.qr_200, [false]);
  assert.deepEqual(run.metrics.qr_5xx, [false]);
  assert.deepEqual(run.metrics.qr_429, [false]);
  assert.equal(run.calls[0].options.headers["X-Forwarded-For"], undefined);

  const summaryOut = run.handleSummary({ metrics: {} });
  assert.ok(Object.hasOwn(summaryOut, "./.local/sprint02/k6-eq01-100.json"));
  const parsed = JSON.parse(summaryOut["./.local/sprint02/k6-eq01-100.json"]);
  assert.equal(parsed.profile, "eq01");
  assert.equal(parsed.target, 100);
  assert.equal(parsed.plateauSeconds, 600);
  assert.equal(parsed.thinkTimeSeconds, 5);
  assert.equal(parsed.publicIdsCount, 100);
});
