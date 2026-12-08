import { readFileSync } from "node:fs";
import { createClient } from "redis";
export const noCache = {
  get: async () => null,
  set: async () => {},
  delete: async () => {},
  close: async () => {},
};
function parseRedisPort(raw) {
  if (raw === undefined || raw === null || raw === "") return 6379;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("REDIS_PORT debe ser un puerto TCP válido (1-65535).");
  return port;
}
function readRedisPassword(config) {
  if (config.passwordFile) {
    const value = readFileSync(config.passwordFile, "utf8").trim();
    if (!value) throw new Error("REDIS_PASSWORD_FILE está vacío.");
    return value;
  }
  return config.password;
}
export function resolveRedisConfigFromEnv(env = process.env) {
  if (env.REDIS_URL) return env.REDIS_URL;
  if (env.REDIS_HOST) {
    return {
      host: env.REDIS_HOST,
      port: env.REDIS_PORT,
      password: env.REDIS_PASSWORD,
      passwordFile: env.REDIS_PASSWORD_FILE,
      requirePassword: env.NODE_ENV === "production",
    };
  }
  return undefined;
}
export function resolveRedisClientOptions(config) {
  const base = {
    disableOfflineQueue: true,
    commandsQueueMaxLength: 100,
    commandOptions: { timeout: 150 },
    socket: {
      connectTimeout: 150,
      reconnectStrategy: (retries) =>
        Math.min(100 * 2 ** Math.min(retries, 5), 3000),
    },
  };
  if (typeof config === "string" && config.trim().length > 0)
    return { ...base, url: config };
  if (config && typeof config === "object" && config.host) {
    const password = readRedisPassword(config);
    if (config.requirePassword && !password)
      throw new Error("Configure REDIS_PASSWORD o REDIS_PASSWORD_FILE.");
    return {
      ...base,
      ...(password ? { password } : {}),
      socket: {
        ...base.socket,
        host: config.host,
        port: parseRedisPort(config.port),
      },
    };
  }
  return null;
}
export function redisCache(config, log = console.log) {
  const options = resolveRedisClientOptions(config);
  if (!options) return noCache;
  const client = createClient(options);
  let degraded = false;
  client.on("error", () => {
    if (!degraded)
      log(JSON.stringify({ event: "public_cache_connection_degraded" }));
    degraded = true;
  });
  client.on("ready", () => {
    if (degraded) log(JSON.stringify({ event: "public_cache_recovered" }));
    degraded = false;
  });
  client.connect().catch(() => {});
  const ready = () => {
    if (!client.isReady) throw Error("Cache unavailable");
    return client;
  };
  return {
    get: (key) => ready().get(key),
    set: (key, value, ttlSeconds) =>
      ready().set(key, value, { EX: ttlSeconds }),
    delete: (key) => ready().del(key),
    close: async () => {
      if (client.isOpen) client.destroy();
    },
  };
}
