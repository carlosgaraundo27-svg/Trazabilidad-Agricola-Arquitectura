import test from "node:test";
import assert from "node:assert/strict";
import {
  EQ01_CONFIG,
  captureAckMatches,
  evaluateEq01,
  evaluateLoad,
  summarizeResourceFrames,
  validateEq01Preflight,
} from "../../scripts/sprint02/measurement-policy.js";
const summary = (limited = 0, errors = 0) => ({
  summary: {
    metrics: {
      http_reqs: { values: { count: 100, rate: 10 } },
      qr_429: { values: { passes: limited } },
      qr_5xx: { values: { passes: errors } },
      qr_correct: { values: { rate: limited || errors ? 0.5 : 1 } },
      qr_success_ms: { values: { "p(95)": 12 } },
    },
  },
});
const frames = [
  {
    hostCpuPercent: 10,
    availableMemoryBytes: 80,
    totalMemoryBytes: 100,
    containers: [{ name: "sprint02-k6", cpuPercent: 30, memoryPercent: 1 }],
  },
];
test("ACK compara contenido normalizado, tolera orden JSONB pero rechaza otro contenido", () => {
  const payload = {
    schemaVersion: 1,
    parcelId: "11111111-1111-4111-8111-111111111111",
    harvestedAt: "2026-01-02T12:00:00.000Z",
    quantity: "1.125",
    unit: "kg",
  };
  const record = { id: "fiction", payload };
  const reversed = Object.fromEntries(Object.entries(payload).reverse());
  assert.equal(
    captureAckMatches(record, {
      clientCaptureId: "fiction",
      payload: reversed,
    }),
    true,
  );
  assert.equal(
    captureAckMatches(record, {
      clientCaptureId: "fiction",
      payload: { ...reversed, quantity: "1.126" },
    }),
    false,
  );
  assert.equal(
    captureAckMatches(record, { clientCaptureId: "other", payload }),
    false,
  );
});
test("no aumenta carga si hay429, sin convertirlos en5xx", () => {
  assert.deepEqual(evaluateLoad(summary(50), frames, 2), {
    requests: 100,
    throughput: 10,
    p95CorrectMs: 12,
    p99CorrectMs: null,
    limited429: 50,
    server5xx: 0,
    correctRate: 0.5,
    canAdvance: false,
    stopReason: "rate_limit_429",
  });
});
test("no aumenta carga sin medición o con recursos agotados", () => {
  assert.equal(evaluateLoad(summary(), [], 2).canAdvance, false);
  assert.equal(
    evaluateLoad(summary(), [{ ...frames[0], hostCpuPercent: 90 }], 2)
      .stopReason,
    "resource_limit",
  );
});
test("permite siguiente etapa solo con respuestas correctas y recursos disponibles", () => {
  assert.equal(evaluateLoad(summary(), frames, 2).canAdvance, true);
  assert.equal(evaluateLoad(summary(0, 1), frames, 2).stopReason, "server_5xx");
});

test("registra p99 y detiene si el proceso servidor llega al presupuesto de un núcleo", () => {
  const data = summary();
  data.summary.metrics.qr_success_ms.values["p(99)"] = 20;
  const result = evaluateLoad(data, [{ ...frames[0], appCpuPercent: 90 }], 4);
  assert.equal(result.p99CorrectMs, 20);
  assert.equal(result.stopReason, "resource_limit");
});

test("un p95 fuera del presupuesto impide avanzar aunque las respuestas sean200", () => {
  const data = summary();
  data.summary.metrics.qr_success_ms.values["p(95)"] = 2100;
  assert.equal(evaluateLoad(data, frames, 4).stopReason, "latency_budget");
});

const ids100 = Array.from(
  { length: 100 },
  (_, i) => `11111111-1111-4111-8111-${String(i).padStart(12, "0")}`,
);

function validEq01Inputs() {
  return {
    report: {
      profile: "eq01",
      stage: "100",
      plateauSeconds: 600,
      summary: {
        metrics: {
          http_reqs: { values: { count: 12000, rate: 18.46 } },
          qr_200: { values: { passes: 12000, rate: 1 } },
          qr_correct: { values: { passes: 12000, rate: 1 } },
          qr_429: { values: { passes: 0, rate: 0 } },
          qr_5xx: { values: { passes: 0, rate: 0 } },
          qr_business_errors: { values: { passes: 0, rate: 0 } },
          qr_transport_errors: { values: { passes: 0, rate: 0 } },
          qr_success_ms: {
            values: {
              avg: 6.2,
              "p(50)": 5.1,
              "p(95)": 14.8,
              "p(99)": 24.3,
              max: 48.0,
            },
          },
          vus_max: { values: { max: 100, value: 100 } },
        },
      },
    },
    observation: {
      requests: 12000,
      distinctKeys: 100,
      distinctVUs: 100,
      oneKeyPerVU: true,
      socketMatchesIp: true,
      trustProxyFalse: true,
      statuses: { 200: 12000 },
    },
    frames: [
      {
        hostCpuPercent: 12.5,
        appCpuPercent: 18.2,
        appRssKb: 140000,
        availableMemoryBytes: 12_000_000_000,
        totalMemoryBytes: 16_000_000_000,
        freeDiskBytes: 60_000_000_000,
        totalDiskBytes: 100_000_000_000,
        containers: [
          {
            name: "sprint02-k6",
            cpuPercent: 28.0,
            memoryPercent: 1.5,
            memoryUsage: "240MiB / 16GiB",
          },
        ],
      },
    ],
    cpuCount: 4,
    exitCode: 0,
    elapsedSeconds: 650,
  };
}

test("EQ01_CONFIG y validateEq01Preflight validan recursos, servicios, 100 IDs y capacidad", () => {
  assert.equal(EQ01_CONFIG.targetVUs, 100);
  assert.equal(EQ01_CONFIG.plateauSeconds, 600);
  assert.equal(EQ01_CONFIG.localIpsRange, "127.16.0.1-127.16.0.100");
  assert.equal(EQ01_CONFIG.p95LimitMs, 2000);
  assert.equal(EQ01_CONFIG.max5xxRate, 0.01);

  const ok = validateEq01Preflight({
    frame: validEq01Inputs().frames[0],
    publicIds: ids100,
    serverHealthy: true,
    dbHealthy: true,
    redisHealthy: true,
    cpuCount: 4,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.uniquePublicIds, 100);

  const missingFrame = validateEq01Preflight({
    frame: null,
    publicIds: ids100.slice(0, 10),
    serverHealthy: false,
    dbHealthy: false,
    redisHealthy: false,
    cpuCount: 1,
  });
  assert.equal(missingFrame.ok, false);
  assert.deepEqual(missingFrame.failures, [
    "missing_resource_preflight",
    "postgres_unhealthy",
    "redis_unhealthy",
    "server_unhealthy",
    "insufficient_public_ids",
    "insufficient_generator_cpus",
  ]);

  const lowRes = validateEq01Preflight({
    frame: {
      availableMemoryBytes: 10,
      totalMemoryBytes: 100,
      freeDiskBytes: 10,
      totalDiskBytes: 100,
    },
    publicIds: null,
    serverHealthy: true,
    dbHealthy: true,
    redisHealthy: true,
    cpuCount: 2,
  });
  assert.equal(lowRes.ok, false);
  assert.ok(lowRes.failures.includes("insufficient_memory"));
  assert.ok(lowRes.failures.includes("insufficient_disk"));
  assert.ok(lowRes.failures.includes("insufficient_public_ids"));
});

test("summarizeResourceFrames agrega máximos/mínimos y maneja arreglos vacíos", () => {
  const empty = summarizeResourceFrames([], 4);
  assert.equal(empty.sampleCount, 0);
  assert.equal(empty.maxHostCpuPercent, null);

  const summaryRes = summarizeResourceFrames(
    [
      validEq01Inputs().frames[0],
      {
        hostCpuPercent: 25.0,
        appCpuPercent: 30.0,
        appRssKb: 180000,
        availableMemoryBytes: 11_000_000_000,
        totalMemoryBytes: 16_000_000_000,
        freeDiskBytes: 55_000_000_000,
        totalDiskBytes: 100_000_000_000,
        containers: [
          {
            name: "sprint02-k6",
            cpuPercent: 80.0,
            memoryPercent: 3.2,
            memoryUsage: "512MiB / 16GiB",
          },
        ],
      },
    ],
    4,
  );
  assert.equal(summaryRes.sampleCount, 2);
  assert.equal(summaryRes.maxHostCpuPercent, 25.0);
  assert.equal(summaryRes.maxAppCpuPercent, 30.0);
  assert.equal(summaryRes.maxAppRssKb, 180000);
  assert.equal(summaryRes.minAvailableMemoryBytes, 11_000_000_000);
  assert.equal(summaryRes.minFreeDiskBytes, 55_000_000_000);
  assert.equal(summaryRes.maxGeneratorCpuNormalizedPercent, 20.0);
  assert.equal(summaryRes.maxGeneratorMemoryUsage, "512MiB / 16GiB");
});

test("evaluateEq01 distingue APROBADO, BLOQUEADO, NO_APROBADO y PARCIAL con evidencia", () => {
  const approved = evaluateEq01(validEq01Inputs());
  assert.equal(approved.verdict, "APROBADO");
  assert.equal(approved.passed, true);
  assert.deepEqual(approved.failedCriteria, []);
  assert.equal(approved.metrics.p50CorrectMs, 5.1);
  assert.equal(approved.metrics.p95CorrectMs, 14.8);
  assert.equal(approved.metrics.p99CorrectMs, 24.3);

  const blocked = evaluateEq01({
    ...validEq01Inputs(),
    observation: null,
    frames: [],
  });
  assert.equal(blocked.verdict, "BLOQUEADO");
  assert.equal(blocked.passed, false);

  const badIdentity = validEq01Inputs();
  badIdentity.observation.distinctKeys = 1;
  badIdentity.observation.oneKeyPerVU = false;
  const resIdentity = evaluateEq01(badIdentity);
  assert.equal(resIdentity.verdict, "NO_APROBADO");
  assert.ok(
    resIdentity.failedCriteria.includes("identityDistributionVerified"),
  );

  const badLatency = validEq01Inputs();
  badLatency.report.summary.metrics.qr_success_ms.values["p(95)"] = 2500;
  assert.equal(evaluateEq01(badLatency).verdict, "NO_APROBADO");

  const bad5xx = validEq01Inputs();
  bad5xx.report.summary.metrics.qr_5xx.values.passes = 150;
  assert.equal(evaluateEq01(bad5xx).verdict, "NO_APROBADO");

  const badDto = validEq01Inputs();
  badDto.report.summary.metrics.qr_correct.values.passes = 11990;
  assert.equal(evaluateEq01(badDto).verdict, "NO_APROBADO");

  const shortPlateau = validEq01Inputs();
  shortPlateau.elapsedSeconds = 120;
  const resShort = evaluateEq01(shortPlateau);
  assert.equal(resShort.verdict, "PARCIAL");
  assert.ok(resShort.failedCriteria.includes("sustainedPlateau"));

  const with429 = validEq01Inputs();
  with429.report.summary.metrics.qr_429.values.passes = 5;
  const res429 = evaluateEq01(with429);
  assert.equal(res429.verdict, "PARCIAL");
  assert.ok(res429.failedCriteria.includes("noUnexplainedInterruptions"));

  const highRes = validEq01Inputs();
  highRes.frames[0].hostCpuPercent = 85;
  const resHighCpu = evaluateEq01(highRes);
  assert.equal(resHighCpu.verdict, "PARCIAL");
  assert.ok(
    resHighCpu.failedCriteria.includes("resourcesMeasuredAndWithinLimits"),
  );
});
