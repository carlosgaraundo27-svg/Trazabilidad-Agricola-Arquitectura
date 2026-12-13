import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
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
import {
  parseCliArgs,
  renderNginxTlsConfig,
  renderNginxTlsFile,
  resolveWwwDomain,
  validateCanonicalDomain,
  validateHostname,
} from "../../scripts/render-nginx-tls.js";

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

  test("Fase 35.0.1 — Nginx HTTP/TLS habilita geolocation=(self) y redirección www canónica sin open redirect", async () => {
    const httpConf = readFileSync("deploy/nginx.conf", "utf8");
    const tlsTemplate = readFileSync("deploy/nginx-tls.conf.template", "utf8");
    const envExample = readFileSync(".env.prod.example", "utf8");

    for (const content of [httpConf, tlsTemplate]) {
      expect(content).toContain(
        'add_header Permissions-Policy "geolocation=(self), microphone=(), camera=()" always;',
      );
      expect(content).not.toContain("geolocation=()");
      expect(content).not.toContain("geolocation=*");
      expect(content).toContain("server_tokens off;");
      expect(content).toContain("proxy_set_header X-Real-IP $remote_addr;");
      expect(content).toContain(
        "proxy_set_header X-Forwarded-For $remote_addr;",
      );
      expect(content).not.toContain("trazaagricola.com");
    }
    expect(envExample).not.toContain("trazaagricola.com");
    expect(tlsTemplate).toContain("ssl_protocols TLSv1.2 TLSv1.3;");
    expect(tlsTemplate).toContain("ssl_session_tickets off;");
    expect(tlsTemplate).toContain("ssl_reject_handshake on;");
    expect(tlsTemplate).toContain(
      'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;',
    );
    expect(tlsTemplate).toContain(
      "return 301 https://{{CANONICAL_DOMAIN}}$request_uri;",
    );
    expect(tlsTemplate).not.toMatch(/return\s+30[1278]\s+[^;]*\$host\b/i);

    expect(validateHostname("TRAZA.EXAMPLE.TEST")).toBe("traza.example.test");
    expect(validateCanonicalDomain("traza.example.test")).toBe(
      "traza.example.test",
    );
    expect(resolveWwwDomain("traza.example.test")).toBe(
      "www.traza.example.test",
    );
    expect(
      resolveWwwDomain("traza.example.test", "portal.traza.example.test"),
    ).toBe("portal.traza.example.test");

    for (const bad of [
      null,
      "",
      "localhost",
      "traza.local",
      "127.0.0.1",
      "192.168.1.1",
      "traza.123",
      "bad domain.test",
      "traza.example.test;return 200;",
      "https://traza.example.test",
      "a".repeat(250) + ".test",
    ]) {
      expect(() => validateHostname(bad)).toThrow();
    }
    expect(() => validateCanonicalDomain("www.traza.example.test")).toThrow(
      /sin prefijo www/,
    );
    expect(() =>
      resolveWwwDomain("traza.example.test", "traza.example.test"),
    ).toThrow(/no puede ser igual/);

    const rendered = renderNginxTlsConfig(tlsTemplate, {
      canonicalDomain: "traza.example.test",
    });
    expect(rendered).toContain(
      "server_name traza.example.test www.traza.example.test;",
    );
    expect(rendered).toContain("server_name www.traza.example.test;");
    expect(rendered).toContain("server_name traza.example.test;");
    expect(rendered).toContain(
      "return 301 https://traza.example.test$request_uri;",
    );
    expect(rendered).toContain("proxy_set_header Host traza.example.test;");
    expect(rendered).not.toMatch(/\{\{[A-Z0-9_]+\}\}|<TU_DOMINIO>/);

    expect(() =>
      renderNginxTlsConfig("", { canonicalDomain: "traza.example.test" }),
    ).toThrow(/está vacía/);
    expect(() =>
      renderNginxTlsConfig("server { listen 8080; }", {
        canonicalDomain: "traza.example.test",
      }),
    ).toThrow(/debe declarar/);
    expect(() =>
      renderNginxTlsConfig(
        "server_name {{CANONICAL_DOMAIN}} {{WWW_DOMAIN}} {{EXTRA}};",
        { canonicalDomain: "traza.example.test" },
      ),
    ).toThrow(/placeholders sin sustituir/);
    expect(() =>
      renderNginxTlsConfig(
        "server_name {{CANONICAL_DOMAIN}} {{WWW_DOMAIN}}; return 301 https://$host$request_uri;",
        { canonicalDomain: "traza.example.test" },
      ),
    ).toThrow(/prohibido usar \$host/);

    expect(
      parseCliArgs([
        "--template",
        "deploy/nginx-tls.conf.template",
        "--canonical",
        "traza.example.test",
        "--www",
        "www.traza.example.test",
        "--output",
        "out.conf",
      ]),
    ).toEqual({
      templatePath: "deploy/nginx-tls.conf.template",
      canonicalDomain: "traza.example.test",
      wwwDomain: "www.traza.example.test",
      outputPath: "out.conf",
    });
    expect(() => parseCliArgs(["--unknown"])).toThrow(/no reconocido/);

    const dir = mkdtempSync(path.join(tmpdir(), "traza-nginx-render-"));
    try {
      const outFile = path.join(dir, "nginx-prod.conf");
      const meta = await renderNginxTlsFile({
        canonicalDomain: "traza.example.test",
        outputPath: outFile,
      });
      expect(meta).toEqual({
        canonicalDomain: "traza.example.test",
        wwwDomain: "www.traza.example.test",
        outputPath: outFile,
      });
      expect(readFileSync(outFile, "utf8")).toContain(
        "return 301 https://traza.example.test$request_uri;",
      );
      await expect(
        renderNginxTlsFile({ canonicalDomain: "traza.example.test" }),
      ).rejects.toThrow(/outputPath es obligatorio/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
