import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolvePostgresConfig } from "../../server/db.js";
import {
  resolveRedisClientOptions,
  resolveRedisConfigFromEnv,
} from "../../server/adapters/public-cache.js";
import {
  createApp,
  IMMUTABLE_ASSETS_CACHE_CONTROL,
  isVersionedAssetPath,
  NO_STORE_CACHE_CONTROL,
  parseTrustProxyHops,
} from "../../server/http.js";
import { AppError } from "../../server/shared/errors.js";

const validPublicId = "9aa2f528-ee5c-4c7e-bc1e-28a2beb9704e";

function createStaticFixture() {
  const dir = mkdtempSync(path.join(tmpdir(), "traza-jest-dist-"));
  const assetsDir = path.join(dir, "assets");
  mkdirSync(assetsDir, { recursive: true });
  writeFileSync(
    path.join(dir, "index.html"),
    "<!doctype html><html><body>TRAZA</body></html>",
    "utf8",
  );
  writeFileSync(
    path.join(assetsDir, "index-D1ZDkXXJ.js"),
    "console.log('ok');",
    "utf8",
  );
  writeFileSync(path.join(assetsDir, "unhashed.txt"), "plain", "utf8");
  return dir;
}

async function withServer(app, fn) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function makeApp({ production = true, trustProxyHops = 0, staticDir } = {}) {
  return createApp({
    services: {
      publication: {
        query: async () => ({ lotCode: "VV-JEST-1", stages: [] }),
      },
      access: {
        authenticate: async () => {
          throw new AppError(401, "UNAUTHENTICATED", "Sesión requerida.");
        },
      },
    },
    db: { query: async () => ({ rows: [{ ok: 1 }] }) },
    origin: "https://traza.example.test",
    production,
    trustProxyHops,
    ...(staticDir ? { staticDir } : {}),
    log: () => {},
  });
}

describe("Fase 32 — Endurecimiento HTTP, trust proxy, Cache-Control y secretos", () => {
  test("parseTrustProxyHops valida enteros 0..2 y rechaza valores inválidos", () => {
    expect(parseTrustProxyHops(undefined)).toBe(0);
    expect(parseTrustProxyHops("")).toBe(0);
    expect(parseTrustProxyHops(0)).toBe(0);
    expect(parseTrustProxyHops("1")).toBe(1);
    expect(parseTrustProxyHops(2)).toBe(2);

    for (const invalid of [true, "true", -1, 3, "3", 1.5, "abc"]) {
      expect(() => parseTrustProxyHops(invalid)).toThrow(
        /TRUST_PROXY_HOPS debe ser un entero entre 0 y 2/,
      );
    }
  });

  test("trust proxy=1 aplica rate limit por cliente real e impide spoofing por X-Forwarded-For", async () => {
    const app = makeApp({ trustProxyHops: 1 });
    expect(app.get("trust proxy")).toBe(1);

    await withServer(app, async (baseUrl) => {
      for (let i = 0; i < 60; i++) {
        const res = await fetch(
          `${baseUrl}/api/public/v1/lots/${validPublicId}`,
          {
            headers: {
              "X-Forwarded-For": "203.0.113.10",
              "X-Forwarded-Proto": "https",
            },
          },
        );
        expect(res.status).toBe(200);
      }

      const spoof = await fetch(
        `${baseUrl}/api/public/v1/lots/${validPublicId}`,
        {
          headers: { "X-Forwarded-For": "198.51.100.77, 203.0.113.10" },
        },
      );
      expect(spoof.status).toBe(429);

      const otherClient = await fetch(
        `${baseUrl}/api/public/v1/lots/${validPublicId}`,
        {
          headers: { "X-Forwarded-For": "203.0.113.20" },
        },
      );
      expect(otherClient.status).toBe(200);
    });
  });

  test("Cache-Control immutable solo en /assets/* versionados y no-store en HTML/API/QR/health", async () => {
    expect(isVersionedAssetPath("index-D1ZDkXXJ.js")).toBe(true);
    expect(isVersionedAssetPath("hero-campo-BM-bamLu.jpg")).toBe(true);
    expect(isVersionedAssetPath("index-D1ZDkXXJ.html")).toBe(false);
    expect(isVersionedAssetPath("plain.txt")).toBe(false);
    expect(isVersionedAssetPath("plain-short.js")).toBe(false);
    expect(isVersionedAssetPath("-12345678.js")).toBe(false);
    expect(isVersionedAssetPath("noext")).toBe(false);

    const fixtureDir = createStaticFixture();
    try {
      const app = makeApp({
        production: true,
        trustProxyHops: 1,
        staticDir: fixtureDir,
      });
      await withServer(app, async (baseUrl) => {
        const asset = await fetch(`${baseUrl}/assets/index-D1ZDkXXJ.js`);
        expect(asset.status).toBe(200);
        expect(asset.headers.get("cache-control")).toBe(
          IMMUTABLE_ASSETS_CACHE_CONTROL,
        );

        const unhashed = await fetch(`${baseUrl}/assets/unhashed.txt`);
        expect(unhashed.status).toBe(200);
        expect(unhashed.headers.get("cache-control")).toBe(
          NO_STORE_CACHE_CONTROL,
        );

        for (const route of [
          "/",
          "/index.html",
          `/q/${validPublicId}`,
          `/api/public/v1/lots/${validPublicId}`,
          "/health",
        ]) {
          const res = await fetch(`${baseUrl}${route}`);
          expect(res.status).toBe(200);
          expect(res.headers.get("cache-control")).toBe(NO_STORE_CACHE_CONTROL);
        }

        const priv = await fetch(`${baseUrl}/api/v1/producers`);
        expect(priv.status).toBe(401);
        expect(priv.headers.get("cache-control")).toBe(NO_STORE_CACHE_CONTROL);

        const health = await fetch(`${baseUrl}/health`);
        expect(health.headers.get("x-frame-options")).toBe("DENY");
        expect(health.headers.get("x-content-type-options")).toBe("nosniff");
        expect(health.headers.get("referrer-policy")).toBe(
          "strict-origin-when-cross-origin",
        );
        expect(health.headers.get("strict-transport-security")).toBe(
          "max-age=31536000; includeSubDomains",
        );
        const csp = health.headers.get("content-security-policy") || "";
        expect(csp).toContain("upgrade-insecure-requests");
        expect(csp).toContain(
          "img-src 'self' data: https://tile.openstreetmap.org",
        );
        expect(csp).not.toMatch(/img-src[^;]*\*/);
      });
    } finally {
      rmSync(fixtureDir, { recursive: true, force: true });
    }
  });

  test("resolvePostgresConfig y resolveRedisClientOptions cargan archivos de secreto y fallan cerrado", () => {
    expect(
      resolvePostgresConfig({ DATABASE_URL: "postgres://u:p@db:5432/app" }),
    ).toEqual({ connectionString: "postgres://u:p@db:5432/app", max: 10 });

    const dir = mkdtempSync(path.join(tmpdir(), "traza-jest-sec-"));
    try {
      const pgFile = path.join(dir, "pg.txt");
      const redisFile = path.join(dir, "redis.txt");
      const emptyFile = path.join(dir, "empty.txt");
      writeFileSync(pgFile, "P@ss:123/456\n", "utf8");
      writeFileSync(redisFile, "R@dis#789\n", "utf8");
      writeFileSync(emptyFile, "   \n", "utf8");

      const pgCfg = resolvePostgresConfig({
        PGHOST: "db",
        PGPORT: "5432",
        PGUSER: "traza_app",
        PGDATABASE: "trazabilidad_prod",
        PGPASSWORD_FILE: pgFile,
      });
      expect(pgCfg).toMatchObject({
        host: "db",
        port: 5432,
        password: "P@ss:123/456",
      });

      const pgDirect = resolvePostgresConfig({
        PGHOST: "db",
        PGUSER: "traza_app",
        PGDATABASE: "trazabilidad_prod",
        PGPASSWORD: "direct-password",
      });
      expect(pgDirect.port).toBe(5432);

      expect(() =>
        resolvePostgresConfig({
          PGHOST: "db",
          PGUSER: "traza_app",
          PGDATABASE: "trazabilidad_prod",
          PGPASSWORD_FILE: emptyFile,
        }),
      ).toThrow(/PGPASSWORD_FILE está vacío/);
      expect(() => resolvePostgresConfig({})).toThrow(/Configure DATABASE_URL/);
      expect(() =>
        resolvePostgresConfig({ PGHOST: "db", PGUSER: "traza_app" }),
      ).toThrow(/Configure PGHOST/);
      expect(() =>
        resolvePostgresConfig({
          PGHOST: "db",
          PGPORT: "abc",
          PGUSER: "u",
          PGDATABASE: "d",
          PGPASSWORD: "p",
        }),
      ).toThrow(/PGPORT debe ser un puerto TCP válido/);

      const redisEnv = resolveRedisConfigFromEnv({
        NODE_ENV: "production",
        REDIS_HOST: "redis",
        REDIS_PORT: "6379",
        REDIS_PASSWORD_FILE: redisFile,
      });
      const redisCfg = resolveRedisClientOptions(redisEnv);
      expect(redisCfg.password).toBe("R@dis#789");
      expect(redisCfg.socket.host).toBe("redis");
      expect(redisCfg.socket.port).toBe(6379);

      expect(resolveRedisClientOptions("redis://127.0.0.1:6379").url).toBe(
        "redis://127.0.0.1:6379",
      );
      expect(resolveRedisConfigFromEnv({})).toBeUndefined();
      expect(
        resolveRedisConfigFromEnv({ REDIS_URL: "redis://127.0.0.1:6379" }),
      ).toBe("redis://127.0.0.1:6379");
      expect(resolveRedisClientOptions(null)).toBeNull();
      expect(() =>
        resolveRedisClientOptions({ host: "redis", passwordFile: emptyFile }),
      ).toThrow(/REDIS_PASSWORD_FILE está vacío/);
      expect(() =>
        resolveRedisClientOptions(
          resolveRedisConfigFromEnv({
            NODE_ENV: "production",
            REDIS_HOST: "redis",
          }),
        ),
      ).toThrow(/Configure REDIS_PASSWORD o REDIS_PASSWORD_FILE/);
      expect(() =>
        resolveRedisClientOptions({
          host: "redis",
          port: "70000",
          password: "p",
        }),
      ).toThrow(/REDIS_PORT debe ser un puerto TCP válido/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
