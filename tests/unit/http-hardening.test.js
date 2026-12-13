import { test } from "node:test";
import assert from "node:assert/strict";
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
} from "../../server/http.js";
import { AppError } from "../../server/shared/errors.js";
import {
  hasHostBasedRedirect,
  parseCliArgs,
  renderNginxTlsConfig,
  renderNginxTlsFile,
  resolveWwwDomain,
  runCli,
  validateCanonicalDomain,
  validateHostname,
} from "../../scripts/render-nginx-tls.js";

const validPublicId = "9aa2f528-ee5c-4c7e-bc1e-28a2beb9704e";

function createStaticFixture() {
  const dir = mkdtempSync(path.join(tmpdir(), "traza-dist-fixture-"));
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
  writeFileSync(
    path.join(assetsDir, "index-C0etjIsu.css"),
    "body{margin:0}",
    "utf8",
  );
  writeFileSync(path.join(assetsDir, "unhashed.txt"), "plain", "utf8");
  writeFileSync(
    path.join(assetsDir, "dynamic-12345678.html"),
    "<p>html</p>",
    "utf8",
  );
  return dir;
}

async function withServer(app, fn) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function makeTestApp({ production = true, staticDir, trustProxyHops = 1 }) {
  return createApp({
    services: {
      publication: {
        query: async () => ({ lotCode: "VV-CACHE-1", stages: [] }),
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
    staticDir,
    log: () => {},
  });
}

test("Cache-Control: aplica immutable solo a /assets/* con hash y no-store al resto de rutas", async () => {
  assert.equal(isVersionedAssetPath("/dist/assets/index-D1ZDkXXJ.js"), true);
  assert.equal(isVersionedAssetPath("/dist/assets/index-C0etjIsu.css"), true);
  assert.equal(
    isVersionedAssetPath("/dist/assets/hero-campo-BM-bamLu.jpg"),
    true,
  );
  assert.equal(isVersionedAssetPath("/dist/assets/unhashed.txt"), false);
  assert.equal(isVersionedAssetPath("/dist/assets/plain-short.js"), false);
  assert.equal(isVersionedAssetPath("/dist/assets/-12345678.js"), false);
  assert.equal(isVersionedAssetPath("/dist/assets/noext"), false);
  assert.equal(
    isVersionedAssetPath("/dist/assets/dynamic-12345678.html"),
    false,
  );

  const fixtureDir = createStaticFixture();
  try {
    const app = makeTestApp({ production: true, staticDir: fixtureDir });
    await withServer(app, async (baseUrl) => {
      const jsAsset = await fetch(`${baseUrl}/assets/index-D1ZDkXXJ.js`);
      assert.equal(jsAsset.status, 200);
      assert.equal(
        jsAsset.headers.get("cache-control"),
        IMMUTABLE_ASSETS_CACHE_CONTROL,
      );

      const cssAsset = await fetch(`${baseUrl}/assets/index-C0etjIsu.css`);
      assert.equal(cssAsset.status, 200);
      assert.equal(
        cssAsset.headers.get("cache-control"),
        IMMUTABLE_ASSETS_CACHE_CONTROL,
      );

      const unhashedAsset = await fetch(`${baseUrl}/assets/unhashed.txt`);
      assert.equal(unhashedAsset.status, 200);
      assert.equal(
        unhashedAsset.headers.get("cache-control"),
        NO_STORE_CACHE_CONTROL,
      );

      const htmlInAssets = await fetch(
        `${baseUrl}/assets/dynamic-12345678.html`,
      );
      assert.equal(htmlInAssets.status, 200);
      assert.equal(
        htmlInAssets.headers.get("cache-control"),
        NO_STORE_CACHE_CONTROL,
      );

      const missingAsset = await fetch(`${baseUrl}/assets/missing-12345678.js`);
      assert.equal(missingAsset.status, 404);
      assert.equal(
        missingAsset.headers.get("cache-control"),
        NO_STORE_CACHE_CONTROL,
      );

      const rootHtml = await fetch(`${baseUrl}/`);
      assert.equal(rootHtml.status, 200);
      assert.equal(
        rootHtml.headers.get("cache-control"),
        NO_STORE_CACHE_CONTROL,
      );

      const indexHtml = await fetch(`${baseUrl}/index.html`);
      assert.equal(indexHtml.status, 200);
      assert.equal(
        indexHtml.headers.get("cache-control"),
        NO_STORE_CACHE_CONTROL,
      );

      const qrHtml = await fetch(`${baseUrl}/q/${validPublicId}`);
      assert.equal(qrHtml.status, 200);
      assert.equal(qrHtml.headers.get("cache-control"), NO_STORE_CACHE_CONTROL);

      const publicApi = await fetch(
        `${baseUrl}/api/public/v1/lots/${validPublicId}`,
      );
      assert.equal(publicApi.status, 200);
      assert.equal(
        publicApi.headers.get("cache-control"),
        NO_STORE_CACHE_CONTROL,
      );

      const privateApi = await fetch(`${baseUrl}/api/v1/producers`);
      assert.equal(privateApi.status, 401);
      assert.equal(
        privateApi.headers.get("cache-control"),
        NO_STORE_CACHE_CONTROL,
      );

      const health = await fetch(`${baseUrl}/health`);
      assert.equal(health.status, 200);
      assert.equal(health.headers.get("cache-control"), NO_STORE_CACHE_CONTROL);
    });
  } finally {
    rmSync(fixtureDir, { recursive: true, force: true });
  }
});

test("Headers de seguridad: helmet aplica CSP estricta y HSTS de defensa en profundidad", async () => {
  const fixtureDir = createStaticFixture();
  try {
    const prodApp = makeTestApp({ production: true, staticDir: fixtureDir });
    await withServer(prodApp, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/health`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("x-frame-options"), "DENY");
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      assert.equal(
        res.headers.get("referrer-policy"),
        "strict-origin-when-cross-origin",
      );
      assert.equal(
        res.headers.get("strict-transport-security"),
        "max-age=31536000; includeSubDomains",
      );
      assert.equal(res.headers.get("x-powered-by"), null);

      const csp = res.headers.get("content-security-policy") || "";
      assert.match(csp, /default-src 'self'/);
      assert.match(csp, /frame-ancestors 'none'/);
      assert.match(
        csp,
        /img-src 'self' data: https:\/\/tile\.openstreetmap\.org(?:;|$)/,
      );
      assert.doesNotMatch(csp, /img-src[^;]*\*/);
      assert.match(csp, /object-src 'none'/);
      assert.match(csp, /script-src 'self'/);
      assert.match(csp, /script-src-attr 'none'/);
      assert.match(csp, /style-src 'self' 'unsafe-inline'/);
      assert.match(csp, /upgrade-insecure-requests/);
    });

    const devApp = makeTestApp({ production: false, staticDir: fixtureDir });
    await withServer(devApp, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/health`);
      const csp = res.headers.get("content-security-policy") || "";
      assert.doesNotMatch(csp, /upgrade-insecure-requests/);
    });
  } finally {
    rmSync(fixtureDir, { recursive: true, force: true });
  }
});

test("resolvePostgresConfig: soporta DATABASE_URL, parámetros discretos, PGPASSWORD_FILE y falla cerrado", () => {
  const fromUrl = resolvePostgresConfig({
    DATABASE_URL: "postgres://u:p@localhost:5432/db",
  });
  assert.equal(fromUrl.connectionString, "postgres://u:p@localhost:5432/db");

  const reservedPass = "P@ss:w/rd?#%123!&+=";
  const fromDiscrete = resolvePostgresConfig({
    PGHOST: "db",
    PGPORT: "5432",
    PGUSER: "traza_app",
    PGDATABASE: "trazabilidad_prod",
    PGPASSWORD: reservedPass,
  });
  assert.equal(fromDiscrete.host, "db");
  assert.equal(fromDiscrete.port, 5432);
  assert.equal(fromDiscrete.password, reservedPass);

  const dir = mkdtempSync(path.join(tmpdir(), "traza-pgsecret-"));
  try {
    const secretFile = path.join(dir, "pgpass");
    writeFileSync(secretFile, `${reservedPass}\n`, "utf8");
    const fromFile = resolvePostgresConfig({
      PGHOST: "db",
      PGUSER: "traza_app",
      PGDATABASE: "trazabilidad_prod",
      PGPASSWORD_FILE: secretFile,
    });
    assert.equal(fromFile.password, reservedPass);

    const emptyFile = path.join(dir, "empty");
    writeFileSync(emptyFile, "   \n", "utf8");
    assert.throws(
      () =>
        resolvePostgresConfig({
          PGHOST: "db",
          PGUSER: "traza_app",
          PGDATABASE: "trazabilidad_prod",
          PGPASSWORD_FILE: emptyFile,
        }),
      /PGPASSWORD_FILE está vacío/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  assert.throws(() => resolvePostgresConfig({}), /Configure DATABASE_URL/);
  assert.throws(
    () => resolvePostgresConfig({ PGHOST: "db", PGUSER: "traza_app" }),
    /Configure PGHOST/,
  );
  assert.throws(
    () =>
      resolvePostgresConfig({
        PGHOST: "db",
        PGPORT: "99999",
        PGUSER: "traza_app",
        PGDATABASE: "trazabilidad_prod",
        PGPASSWORD: "ok",
      }),
    /PGPORT debe ser un puerto TCP válido/,
  );
});

test("resolveRedisClientOptions y resolveRedisConfigFromEnv: soportan URL, archivos de secreto y fallan cerrado", () => {
  const fromUrl = resolveRedisClientOptions("redis://127.0.0.1:6379");
  assert.equal(fromUrl.url, "redis://127.0.0.1:6379");

  const reservedPass = 'R@d:is/P?a#s%s"123\\!';
  const fromDiscrete = resolveRedisClientOptions({
    host: "redis",
    port: 6379,
    password: reservedPass,
  });
  assert.equal(fromDiscrete.socket.host, "redis");
  assert.equal(fromDiscrete.socket.port, 6379);
  assert.equal(fromDiscrete.password, reservedPass);

  const dir = mkdtempSync(path.join(tmpdir(), "traza-redis-secret-"));
  try {
    const secretFile = path.join(dir, "redispass");
    writeFileSync(secretFile, `${reservedPass}\n`, "utf8");
    const envCfg = resolveRedisConfigFromEnv({
      NODE_ENV: "production",
      REDIS_HOST: "redis",
      REDIS_PORT: "6379",
      REDIS_PASSWORD_FILE: secretFile,
    });
    const fromFile = resolveRedisClientOptions(envCfg);
    assert.equal(fromFile.password, reservedPass);

    const emptyFile = path.join(dir, "empty");
    writeFileSync(emptyFile, "\n", "utf8");
    assert.throws(
      () =>
        resolveRedisClientOptions({ host: "redis", passwordFile: emptyFile }),
      /REDIS_PASSWORD_FILE está vacío/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  assert.throws(
    () =>
      resolveRedisClientOptions(
        resolveRedisConfigFromEnv({
          NODE_ENV: "production",
          REDIS_HOST: "redis",
        }),
      ),
    /Configure REDIS_PASSWORD o REDIS_PASSWORD_FILE/,
  );
  assert.throws(
    () =>
      resolveRedisClientOptions({
        host: "redis",
        port: "0",
        password: "secret",
      }),
    /REDIS_PORT debe ser un puerto TCP válido/,
  );
  assert.equal(resolveRedisConfigFromEnv({}), undefined);
  assert.equal(
    resolveRedisConfigFromEnv({ REDIS_URL: "redis://redis:6379" }),
    "redis://redis:6379",
  );
  assert.equal(resolveRedisClientOptions(undefined), null);
});

test("Nginx HTTP y TLS: Permissions-Policy geolocation=(self) y redirección www sin open redirect", async () => {
  const httpConf = readFileSync("deploy/nginx.conf", "utf8");
  const tlsTemplate = readFileSync("deploy/nginx-tls.conf.template", "utf8");

  assert.match(
    httpConf,
    /add_header Permissions-Policy "geolocation=\(self\), microphone=\(\), camera=\(\)" always;/,
  );
  assert.doesNotMatch(httpConf, /geolocation=\(\)/);
  assert.match(
    tlsTemplate,
    /add_header Permissions-Policy "geolocation=\(self\), microphone=\(\), camera=\(\)" always;/,
  );
  assert.doesNotMatch(tlsTemplate, /geolocation=\(\)/);
  assert.equal(hasHostBasedRedirect(tlsTemplate), false);
  assert.equal(
    hasHostBasedRedirect("return 301 https://$host$request_uri;"),
    true,
  );

  assert.equal(validateHostname("TRAZA.EXAMPLE.TEST"), "traza.example.test");
  assert.equal(
    validateCanonicalDomain("traza.example.test"),
    "traza.example.test",
  );
  assert.equal(
    resolveWwwDomain("traza.example.test"),
    "www.traza.example.test",
  );
  assert.equal(
    resolveWwwDomain("traza.example.test", "portal.traza.example.test"),
    "portal.traza.example.test",
  );

  assert.throws(() => validateHostname(null), TypeError);
  for (const bad of [
    "",
    "localhost",
    "traza.local",
    "127.0.0.1",
    "traza.123",
    "bad domain.test",
    "https://traza.example.test",
    "a".repeat(250) + ".test",
  ]) {
    assert.throws(() => validateHostname(bad));
  }
  assert.throws(
    () => validateCanonicalDomain("www.traza.example.test"),
    /sin prefijo www/,
  );
  assert.throws(
    () => resolveWwwDomain("traza.example.test", "traza.example.test"),
    /no puede ser igual/,
  );

  const rendered = renderNginxTlsConfig(tlsTemplate, {
    canonicalDomain: "traza.example.test",
  });
  assert.match(
    rendered,
    /return 301 https:\/\/traza\.example\.test\$request_uri;/,
  );
  assert.match(rendered, /listen 8080 default_server;/);
  assert.match(rendered, /listen 8443 ssl default_server;/);
  assert.match(rendered, /ssl_reject_handshake on;/);

  assert.throws(() => renderNginxTlsConfig(null), TypeError);
  assert.throws(
    () =>
      renderNginxTlsConfig("   ", { canonicalDomain: "traza.example.test" }),
    /está vacía/,
  );
  assert.throws(
    () =>
      renderNginxTlsConfig("server { listen 8080; }", {
        canonicalDomain: "traza.example.test",
      }),
    /debe declarar/,
  );
  assert.throws(
    () =>
      renderNginxTlsConfig(
        "server_name {{CANONICAL_DOMAIN}} {{WWW_DOMAIN}} {{EXTRA}};",
        { canonicalDomain: "traza.example.test" },
      ),
    /placeholders sin sustituir/,
  );
  assert.throws(
    () =>
      renderNginxTlsConfig(
        "server_name {{CANONICAL_DOMAIN}} {{WWW_DOMAIN}}; return 301 https://$host$request_uri;",
        { canonicalDomain: "traza.example.test" },
      ),
    /prohibido usar \$host/,
  );

  assert.deepEqual(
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
    {
      templatePath: "deploy/nginx-tls.conf.template",
      canonicalDomain: "traza.example.test",
      wwwDomain: "www.traza.example.test",
      outputPath: "out.conf",
    },
  );
  assert.throws(() => parseCliArgs(["--unknown"]), /no reconocido/);

  const dir = mkdtempSync(path.join(tmpdir(), "traza-nginx-unit-"));
  try {
    const outFile = path.join(dir, "nginx-prod.conf");
    const logs = [];
    const res = await runCli(
      [
        "--template",
        "deploy/nginx-tls.conf.template",
        "--canonical",
        "traza.example.test",
        "--output",
        outFile,
      ],
      (line) => logs.push(line),
    );
    assert.equal(res.canonicalDomain, "traza.example.test");
    assert.equal(res.wwwDomain, "www.traza.example.test");
    assert.match(logs[0], /OK: Nginx TLS renderizado/);
    assert.match(
      readFileSync(outFile, "utf8"),
      /return 301 https:\/\/traza\.example\.test\$request_uri;/,
    );
    await assert.rejects(
      () => renderNginxTlsFile({ canonicalDomain: "traza.example.test" }),
      TypeError,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
