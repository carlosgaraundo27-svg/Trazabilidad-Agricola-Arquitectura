import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

/**
 * EQ-01: Rendimiento de consulta pública QR (/api/public/v1/lots/:id)
 * Progresión escalonada local: smoke (1 VU) -> 10 VU -> 50 VU -> 100 VU.
 *
 * Mide por separado:
 *  - qr_success_ms: latencia (incluyendo p95/p99) SOLO de respuestas HTTP 200 con DTO válido
 *    (evita que rechazos rápidos 429 mejoren artificialmente el p95).
 *  - qr_5xx: proporción de errores de servidor (objetivo propuesto < 1%).
 *  - qr_429: proporción de respuestas limitadas por rate limiting (60 req/min/IP en producción).
 *  - qr_valid_dto: respuestas HTTP 200 con contrato DTO público mínimo válido (sin campos privados).
 *
 * Uso:
 *   k6 run -e BASE_URL=http://localhost:3000 -e PUBLIC_ID=<uuid> tests/k6/qr-performance.js
 *   k6 run -e BASE_URL=http://localhost:3000 -e PUBLIC_ID=<uuid> -e STAGE=smoke tests/k6/qr-performance.js
 */

const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const PUBLIC_ID = __ENV.PUBLIC_ID || "";
const STAGE = __ENV.STAGE || "stepped";
const SUMMARY_OUT = __ENV.SUMMARY_OUT || "";

if (!/^[a-f0-9-]{36}$/i.test(PUBLIC_ID)) {
  throw new Error(
    "Se requiere PUBLIC_ID (UUID v4 de un lote publicado). Ejemplo: -e PUBLIC_ID=...",
  );
}

const qr5xx = new Rate("qr_5xx");
const qr429 = new Rate("qr_429");
const qrValidDto = new Rate("qr_valid_dto");
const qrSuccessMs = new Trend("qr_success_ms", true);
const count200 = new Counter("qr_http_200");
const count429 = new Counter("qr_http_429");
const count5xx = new Counter("qr_http_5xx");
const countOther = new Counter("qr_http_other");

const stageProfiles = {
  smoke: [
    { duration: "5s", target: 1 },
    { duration: "10s", target: 1 },
    { duration: "5s", target: 0 },
  ],
  10: [
    { duration: "5s", target: 10 },
    { duration: "15s", target: 10 },
    { duration: "5s", target: 0 },
  ],
  50: [
    { duration: "5s", target: 50 },
    { duration: "15s", target: 50 },
    { duration: "5s", target: 0 },
  ],
  100: [
    { duration: "5s", target: 100 },
    { duration: "15s", target: 100 },
    { duration: "5s", target: 0 },
  ],
  stepped: [
    // Smoke: 1 VU
    { duration: "5s", target: 1 },
    { duration: "5s", target: 1 },
    // Escalado 10 VU
    { duration: "5s", target: 10 },
    { duration: "10s", target: 10 },
    // Escalado 50 VU
    { duration: "5s", target: 50 },
    { duration: "10s", target: 50 },
    // Escalado 100 VU
    { duration: "5s", target: 100 },
    { duration: "10s", target: 100 },
    // Bajada controlada
    { duration: "5s", target: 0 },
  ],
};

if (!Object.hasOwn(stageProfiles, STAGE)) {
  throw new Error(
    `STAGE inválido '${STAGE}'. Valores permitidos: ${Object.keys(stageProfiles).join(", ")}`,
  );
}

export const options = {
  summaryTrendStats: ["avg", "min", "med", "max", "p(95)", "p(99)"],
  scenarios: {
    qr_public_read: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: stageProfiles[STAGE],
      gracefulRampDown: "5s",
    },
  },
  thresholds: {
    qr_5xx: [
      { threshold: "rate<0.01", abortOnFail: true, delayAbortEval: "5s" },
    ],
    qr_success_ms: ["p(95)<=2000"],
  },
};

export default function () {
  const res = http.get(`${BASE_URL}/api/public/v1/lots/${PUBLIC_ID}`, {
    timeout: "5s",
    redirects: 0,
  });

  const is5xx = res.status >= 500 && res.status <= 599;
  const is429 = res.status === 429;
  qr5xx.add(is5xx);
  qr429.add(is429);

  if (is5xx) count5xx.add(1);
  else if (is429) count429.add(1);
  else if (res.status === 200) count200.add(1);
  else countOther.add(1);

  let validDto = false;
  if (res.status === 200) {
    try {
      const dto = res.json();
      const keys = Object.keys(dto).sort();
      validDto =
        keys.length === 2 &&
        keys[0] === "lotCode" &&
        keys[1] === "stages" &&
        typeof dto.lotCode === "string" &&
        Array.isArray(dto.stages) &&
        dto.stages.length > 0;
    } catch {
      validDto = false;
    }
    if (validDto) {
      qrSuccessMs.add(res.timings.duration);
    }
  }

  qrValidDto.add(validDto);
  check(res, {
    "sin errores 5xx": (r) => r.status < 500,
    "HTTP 200 con DTO minimo valido (o 429 esperado por rate-limit)": (r) =>
      (r.status === 200 && validDto) || r.status === 429,
  });

  sleep(0.5);
}

export function handleSummary(data) {
  const payload = {
    executedAt: new Date().toISOString(),
    target: BASE_URL,
    publicId: PUBLIC_ID,
    stage: STAGE,
    stagesConfig: stageProfiles[STAGE],
    note: "Ejecucion local en laptop contra Docker Compose (1 IP loopback). El limitador publico (60 req/min/IP) genera HTTP 429 intencionalmente para proteccion contra abuso; qr_success_ms mide exclusivamente HTTP 200 validos.",
    metrics: {
      http_reqs: data.metrics.http_reqs?.values,
      vus_max: data.metrics.vus_max?.values,
      qr_http_200: data.metrics.qr_http_200?.values,
      qr_http_429: data.metrics.qr_http_429?.values,
      qr_http_5xx: data.metrics.qr_http_5xx?.values,
      qr_http_other: data.metrics.qr_http_other?.values,
      qr_5xx: data.metrics.qr_5xx?.values,
      qr_429: data.metrics.qr_429?.values,
      qr_valid_dto: data.metrics.qr_valid_dto?.values,
      qr_success_ms: data.metrics.qr_success_ms?.values,
      http_req_duration: data.metrics.http_req_duration?.values,
    },
  };
  const out = {};
  if (SUMMARY_OUT) {
    out[SUMMARY_OUT] = JSON.stringify(payload, null, 2) + "\n";
  }
  return out;
}
