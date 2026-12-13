import { syncInput } from "../../server/modules/harvest/sync-domain.js";

const UUID_REGEX = /^[a-f0-9-]{36}$/;

export const EQ01_CONFIG = Object.freeze({
  profile: "eq01",
  stage: "100",
  targetVUs: 100,
  rampUpSeconds: 30,
  plateauSeconds: 600,
  rampDownSeconds: 15,
  restSeconds: 5,
  thinkTimeSeconds: 5,
  minPublicIds: 100,
  sampleIntervalSeconds: 3,
  localIpsRange: "127.16.0.1-127.16.0.100",
  p95LimitMs: 2000,
  max5xxRate: 0.01,
  maxHostCpuPercent: 70,
  maxAppCpuPercent: 80,
  maxGeneratorCpuPerCorePercent: 70,
  maxGeneratorMemoryPercent: 80,
  minFreeDiskRatio: 0.2,
  minAvailableMemoryRatio: 0.2,
});

export function captureAckMatches(record, body) {
  const parsed = syncInput.safeParse(body.payload);
  return (
    body.clientCaptureId === record.id &&
    parsed.success &&
    Object.keys(record.payload).every(
      (field) => parsed.data[field] === record.payload[field],
    )
  );
}

function metricCount(metrics, name, totalRequests) {
  return (
    metrics[name]?.values?.passes ??
    Math.round((metrics[name]?.values?.rate ?? 0) * totalRequests)
  );
}

export function evaluateLoad(report, frames, cpuCount) {
  const metrics = report.summary.metrics;
  const requests = metrics.http_reqs?.values.count ?? 0;
  const result = {
    requests,
    throughput: metrics.http_reqs?.values.rate ?? null,
    p95CorrectMs: metrics.qr_success_ms?.values["p(95)"] ?? null,
    p99CorrectMs: metrics.qr_success_ms?.values["p(99)"] ?? null,
    limited429: metricCount(metrics, "qr_429", requests),
    server5xx: metricCount(metrics, "qr_5xx", requests),
    correctRate: metrics.qr_correct?.values.rate ?? 0,
  };
  const generator = frames.flatMap((frame) =>
    frame.containers.filter((c) => c.name === "sprint02-k6"),
  );
  let stopReason = null;
  if (!requests || !frames.length || !generator.length)
    stopReason = "insufficient_measurement";
  else if (result.server5xx) stopReason = "server_5xx";
  else if (result.limited429) stopReason = "rate_limit_429";
  else if (result.correctRate !== 1)
    stopReason = "incorrect_or_transport_response";
  else if (result.p95CorrectMs > EQ01_CONFIG.p95LimitMs)
    stopReason = "latency_budget";
  else if (hasResourceViolation(frames, generator, cpuCount))
    stopReason = "resource_limit";
  return { ...result, canAdvance: stopReason === null, stopReason };
}

function hasResourceViolation(frames, generator, cpuCount) {
  const safeCpu = Math.max(1, cpuCount);
  const hostOrAppExceeded = frames.some(
    (f) =>
      f.hostCpuPercent > EQ01_CONFIG.maxHostCpuPercent ||
      (f.appCpuPercent ?? 0) > EQ01_CONFIG.maxAppCpuPercent ||
      f.freeDiskBytes < f.totalDiskBytes * EQ01_CONFIG.minFreeDiskRatio ||
      f.availableMemoryBytes <
        f.totalMemoryBytes * EQ01_CONFIG.minAvailableMemoryRatio,
  );
  const generatorExceeded = generator.some(
    (g) =>
      g.cpuPercent / safeCpu > EQ01_CONFIG.maxGeneratorCpuPerCorePercent ||
      g.memoryPercent > EQ01_CONFIG.maxGeneratorMemoryPercent,
  );
  return hostOrAppExceeded || generatorExceeded;
}

export function validateEq01Preflight({
  frame,
  publicIds,
  serverHealthy,
  dbHealthy,
  redisHealthy,
  cpuCount,
}) {
  const failures = [];
  if (!frame || !frame.totalMemoryBytes || !frame.totalDiskBytes) {
    failures.push("missing_resource_preflight");
  } else {
    if (
      frame.availableMemoryBytes <
      frame.totalMemoryBytes * EQ01_CONFIG.minAvailableMemoryRatio
    )
      failures.push("insufficient_memory");
    if (
      frame.freeDiskBytes <
      frame.totalDiskBytes * EQ01_CONFIG.minFreeDiskRatio
    )
      failures.push("insufficient_disk");
  }
  if (!dbHealthy) failures.push("postgres_unhealthy");
  if (!redisHealthy) failures.push("redis_unhealthy");
  if (!serverHealthy) failures.push("server_unhealthy");
  const validIds = Array.isArray(publicIds)
    ? new Set(publicIds.filter((id) => UUID_REGEX.test(String(id))))
    : new Set();
  if (validIds.size < EQ01_CONFIG.minPublicIds)
    failures.push("insufficient_public_ids");
  if (!Number.isInteger(cpuCount) || cpuCount < 2)
    failures.push("insufficient_generator_cpus");
  return {
    ok: failures.length === 0,
    failures,
    uniquePublicIds: validIds.size,
  };
}

export function summarizeResourceFrames(frames, cpuCount) {
  const safeCpu = Math.max(1, cpuCount || 1);
  if (!Array.isArray(frames) || frames.length === 0) {
    return {
      sampleCount: 0,
      generatorSampleCount: 0,
      maxHostCpuPercent: null,
      maxAppCpuPercent: null,
      maxAppRssKb: null,
      minAvailableMemoryBytes: null,
      minFreeDiskBytes: null,
      maxGeneratorCpuPercent: null,
      maxGeneratorCpuNormalizedPercent: null,
      maxGeneratorMemoryPercent: null,
      maxGeneratorMemoryUsage: null,
    };
  }
  const generator = frames.flatMap((frame) =>
    (frame.containers ?? []).filter((c) => c.name === "sprint02-k6"),
  );
  const maxOf = (values) => (values.length ? Math.max(...values) : null);
  const minOf = (values) => (values.length ? Math.min(...values) : null);
  const maxGenCpu = maxOf(generator.map((g) => g.cpuPercent));
  let maxGenMemEntry = null;
  for (const g of generator) {
    if (!maxGenMemEntry || g.memoryPercent > maxGenMemEntry.memoryPercent) {
      maxGenMemEntry = g;
    }
  }
  return {
    sampleCount: frames.length,
    generatorSampleCount: generator.length,
    maxHostCpuPercent: maxOf(frames.map((f) => f.hostCpuPercent)),
    maxAppCpuPercent: maxOf(
      frames
        .map((f) => f.appCpuPercent)
        .filter((v) => typeof v === "number" && Number.isFinite(v)),
    ),
    maxAppRssKb: maxOf(
      frames
        .map((f) => f.appRssKb)
        .filter((v) => typeof v === "number" && Number.isFinite(v)),
    ),
    minAvailableMemoryBytes: minOf(frames.map((f) => f.availableMemoryBytes)),
    minFreeDiskBytes: minOf(frames.map((f) => f.freeDiskBytes)),
    maxGeneratorCpuPercent: maxGenCpu,
    maxGeneratorCpuNormalizedPercent:
      maxGenCpu === null ? null : maxGenCpu / safeCpu,
    maxGeneratorMemoryPercent: maxGenMemEntry?.memoryPercent ?? null,
    maxGeneratorMemoryUsage: maxGenMemEntry?.memoryUsage ?? null,
  };
}

function checkIdentityDistribution(observation) {
  if (!observation) return false;
  return (
    observation.distinctVUs === EQ01_CONFIG.targetVUs &&
    observation.distinctKeys === EQ01_CONFIG.targetVUs &&
    observation.oneKeyPerVU === true &&
    observation.socketMatchesIp === true &&
    observation.trustProxyFalse === true
  );
}

export function evaluateEq01({
  report,
  observation,
  frames,
  cpuCount,
  exitCode,
  elapsedSeconds,
}) {
  const metrics = report?.summary?.metrics ?? {};
  const requests = metrics.http_reqs?.values?.count ?? 0;
  const server5xx = metricCount(metrics, "qr_5xx", requests);
  const limited429 = metricCount(metrics, "qr_429", requests);
  const businessErrors = metricCount(metrics, "qr_business_errors", requests);
  const transportErrors = metricCount(metrics, "qr_transport_errors", requests);
  const validDto = metricCount(metrics, "qr_correct", requests);
  const http200 =
    metrics.qr_200?.values?.passes ??
    observation?.statuses?.["200"] ??
    validDto;
  const server5xxRate = requests > 0 ? server5xx / requests : 1;
  const successStats = metrics.qr_success_ms?.values ?? {};
  const p50CorrectMs = successStats["p(50)"] ?? successStats.med ?? null;
  const p95CorrectMs = successStats["p(95)"] ?? null;
  const p99CorrectMs = successStats["p(99)"] ?? null;
  const avgCorrectMs = successStats.avg ?? null;
  const maxCorrectMs = successStats.max ?? null;
  const throughput = metrics.http_reqs?.values?.rate ?? null;
  const vusMax =
    metrics.vus_max?.values?.max ?? metrics.vus_max?.values?.value ?? 0;

  const safeFrames = Array.isArray(frames) ? frames : [];
  const generator = safeFrames.flatMap((frame) =>
    (frame.containers ?? []).filter((c) => c.name === "sprint02-k6"),
  );
  const resources = summarizeResourceFrames(safeFrames, cpuCount);

  const criteria = {
    sustainedPlateau:
      report?.profile === EQ01_CONFIG.profile &&
      report?.stage === EQ01_CONFIG.stage &&
      report?.plateauSeconds === EQ01_CONFIG.plateauSeconds &&
      vusMax >= EQ01_CONFIG.targetVUs &&
      Number(elapsedSeconds) >= EQ01_CONFIG.plateauSeconds,
    p95WithinBudget:
      p95CorrectMs !== null && p95CorrectMs <= EQ01_CONFIG.p95LimitMs,
    server5xxUnderLimit: requests > 0 && server5xxRate < EQ01_CONFIG.max5xxRate,
    dtoValidOnSuccess: http200 > 0 && validDto === http200,
    identityDistributionVerified: checkIdentityDistribution(observation),
    resourcesMeasuredAndWithinLimits:
      safeFrames.length > 0 &&
      generator.length > 0 &&
      !hasResourceViolation(safeFrames, generator, cpuCount),
    noUnexplainedInterruptions:
      exitCode === 0 &&
      limited429 === 0 &&
      businessErrors === 0 &&
      transportErrors === 0,
  };

  const failedCriteria = Object.entries(criteria)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);

  let verdict = "APROBADO";
  if (!requests || !safeFrames.length || !generator.length || !observation) {
    verdict = "BLOQUEADO";
  } else if (
    !criteria.p95WithinBudget ||
    !criteria.server5xxUnderLimit ||
    !criteria.dtoValidOnSuccess ||
    !criteria.identityDistributionVerified
  ) {
    verdict = "NO_APROBADO";
  } else if (failedCriteria.length > 0) {
    verdict = "PARCIAL";
  }

  return {
    verdict,
    passed: verdict === "APROBADO",
    failedCriteria,
    criteria,
    elapsedSeconds: Number(elapsedSeconds) || 0,
    exitCode,
    metrics: {
      requests,
      http200,
      validDto,
      limited429,
      server5xx,
      server5xxRate,
      businessErrors,
      transportErrors,
      p50CorrectMs,
      p95CorrectMs,
      p99CorrectMs,
      avgCorrectMs,
      maxCorrectMs,
      throughput,
      vusMax,
    },
    resources,
  };
}
