import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

// En otra máquina/runner exclusivamente. Una etapa por ejecución y revisión humana.
const stage = __ENV.SPRINT02_STAGE || "smoke";
const profile = __ENV.SPRINT02_TRAFFIC_PROFILE || "abuse";
if (!["abuse", "capacity", "eq01"].includes(profile))
  throw new Error("Perfil inválido");
const levels = {
  smoke: 1,
  10: 10,
  50: 50,
  100: 100,
  250: 250,
  500: 500,
  1000: 1000,
  2000: 2000,
};
const target = levels[stage];
const base = __ENV.SPRINT02_BASE_URL || "";
const id = __ENV.SPRINT02_PUBLIC_ID || "";
if (
  __ENV.SPRINT02_INDEPENDENT_HOST !== "true" ||
  base !== "http://127.0.0.1:3302" ||
  !Object.hasOwn(levels, stage) ||
  !/^[a-f0-9]{40}$/.test(__ENV.SPRINT02_SOURCE_SHA || "") ||
  !/^[a-f0-9-]{36}$/.test(id)
)
  throw new Error(
    "Solo laboratorio independiente en 127.0.0.1:3302 con SHA e ID ficticio explícitos.",
  );
if (profile === "eq01" && stage !== "100")
  throw new Error("El perfil eq01 requiere exactamente la etapa 100 VU.");

const serverErrors = new Rate("qr_5xx");
const limited = new Rate("qr_429");
const businessErrors = new Rate("qr_business_errors");
const transportErrors = new Rate("qr_transport_errors");
const status200 = new Rate("qr_200");
const correct = new Rate("qr_correct");
const successDuration = new Trend("qr_success_ms", true);

const multiOrigin = profile === "capacity" || profile === "eq01";
const holdDuration =
  profile === "eq01"
    ? "10m"
    : profile === "capacity"
      ? stage === "smoke"
        ? "10s"
        : "60s"
      : ({ smoke: "10s", 100: "10m" }[stage] ?? "2m");
const ids = multiOrigin ? JSON.parse(__ENV.SPRINT02_PUBLIC_IDS || "[]") : [id];
if (ids.some((value) => !/^[a-f0-9-]{36}$/.test(value)))
  throw new Error("IDs inválidos");
if (profile === "eq01" && new Set(ids).size < 100)
  throw new Error(
    "El perfil eq01 requiere al menos 100 identificadores públicos ficticios.",
  );

export const options = {
  summaryTrendStats: ["avg", "min", "med", "max", "p(50)", "p(95)", "p(99)"],
  scenarios: {
    qr: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: stage === "smoke" ? "5s" : "30s", target },
        {
          duration: holdDuration,
          target,
        },
        { duration: multiOrigin ? "15s" : "30s", target: 0 },
        { duration: multiOrigin ? "5s" : "30s", target: 0 },
      ],
      gracefulRampDown: "5s",
    },
  },
  thresholds: {
    qr_5xx: [
      { threshold: "rate<0.01", abortOnFail: true, delayAbortEval: "10s" },
    ],
    qr_correct: ["rate==1"],
    qr_success_ms: ["p(95)<=2000"],
  },
};
export default function qrRequest() {
  const selectedId = ids.length ? ids[(__VU - 1 + __ITER) % ids.length] : id;
  const response = http.get(`${base}/api/public/v1/lots/${selectedId}`, {
    timeout: "5s",
    redirects: 0,
    headers: { "X-Sprint02-VU": String(__VU) },
  });
  serverErrors.add(response.status >= 500 && response.status <= 599);
  limited.add(response.status === 429);
  businessErrors.add(
    response.status >= 400 && response.status < 500 && response.status !== 429,
  );
  transportErrors.add(response.status === 0);
  status200.add(response.status === 200);
  let valid = false;
  if (response.status === 200) {
    try {
      const dto = response.json();
      valid =
        Object.keys(dto).length === 2 &&
        dto.lotCode === "VV-DEMO-001" &&
        dto.stages.length === 2 &&
        dto.stages.every(
          (s) =>
            Object.keys(s).length === 3 &&
            ["date", "description", "stage"].every((key) =>
              Object.hasOwn(s, key),
            ),
        ) &&
        dto.stages[0].stage === "harvest" &&
        dto.stages[1].stage === "consolidation";
    } catch {
      valid = false;
    }
  }
  correct.add(valid);
  check(response, { "200 con DTO ficticio permitido": () => valid });
  if (valid) successDuration.add(response.timings.duration);
  sleep(multiOrigin ? 5 : 1);
}
export function handleSummary(data) {
  const prefix = profile === "abuse" ? "" : `${profile}-`;
  return {
    [`./.local/sprint02/k6-${prefix}${stage}.json`]: JSON.stringify(
      {
        sourceSha: __ENV.SPRINT02_SOURCE_SHA,
        measuredAt: new Date().toISOString(),
        stage,
        target,
        profile,
        plateauSeconds: profile === "eq01" ? 600 : null,
        thinkTimeSeconds: multiOrigin ? 5 : 1,
        publicIdsCount: ids.length,
        note: "Umbrales EQ propuestos, no requisitos de nota. 429 no cuenta como respuesta correcta.",
        summary: data,
      },
      null,
      2,
    ),
  };
}
