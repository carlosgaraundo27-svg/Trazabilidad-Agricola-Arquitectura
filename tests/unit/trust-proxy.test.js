import { test } from "node:test";
import assert from "node:assert/strict";
import { IncomingMessage, ServerResponse } from "node:http";
import { Duplex } from "node:stream";
import { createApp, parseTrustProxyHops } from "../../server/http.js";

const validPublicId = "9aa2f528-ee5c-4c7e-bc1e-28a2beb9704e";

function makeStubServices() {
  return {
    publication: {
      query: async () => ({
        lotCode: "VV-PROXY-TEST",
        stages: [
          { stage: "harvest", date: "2026-01-02", description: "Ejemplo" },
        ],
      }),
    },
    access: {
      authenticate: async () => {
        throw Object.assign(new Error("No autenticado"), { status: 401 });
      },
    },
  };
}

function makeApp(trustProxyHops) {
  return createApp({
    services: makeStubServices(),
    db: { query: async () => ({ rows: [{ ok: 1 }] }) },
    origin: "https://traza.example.test",
    production: true,
    log: () => {},
    ...(trustProxyHops === undefined ? {} : { trustProxyHops }),
  });
}

function invoke(app, { path, headers = {}, remoteAddress = "127.0.0.1" }) {
  return new Promise((resolve, reject) => {
    const socket = new Duplex({
      read() {},
      write(_chunk, _enc, cb) {
        cb();
      },
    });
    socket.remoteAddress = remoteAddress;
    socket.remoteFamily = "IPv4";

    const req = new IncomingMessage(socket);
    req.method = "GET";
    req.url = path;
    req.headers = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
    );
    req.push(null);

    const chunks = [];
    const res = new ServerResponse(req);
    res.assignSocket(socket);
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    res.write = (chunk, enc, cb) => {
      if (chunk)
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return origWrite(chunk, enc, cb);
    };
    res.end = (chunk, enc, cb) => {
      if (chunk)
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const result = origEnd(chunk, enc, cb);
      const raw = Buffer.concat(chunks).toString("utf8");
      const bodyIndex = raw.indexOf("\r\n\r\n");
      const text = bodyIndex >= 0 ? raw.slice(bodyIndex + 4) : raw;
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        // respuesta no JSON
      }
      resolve({
        status: res.statusCode,
        ip: req.ip,
        protocol: req.protocol,
        secure: req.secure,
        json,
        text,
      });
      return result;
    };

    try {
      app(req, res);
    } catch (err) {
      reject(err);
    }
  });
}

test("TRUST_PROXY_HOPS: valor predeterminado desactiva trust proxy y usa IP y protocolo de socket", async () => {
  assert.equal(parseTrustProxyHops(undefined), 0);
  assert.equal(parseTrustProxyHops(null), 0);
  assert.equal(parseTrustProxyHops(""), 0);
  assert.equal(parseTrustProxyHops("0"), 0);
  assert.equal(parseTrustProxyHops(0), 0);

  const app = makeApp();
  assert.equal(app.get("trust proxy"), false);

  const res = await invoke(app, {
    path: "/health",
    headers: {
      "X-Forwarded-For": "203.0.113.99",
      "X-Forwarded-Proto": "https",
    },
    remoteAddress: "127.0.0.1",
  });
  assert.equal(res.status, 200);
  assert.equal(res.ip, "127.0.0.1");
  assert.equal(res.protocol, "http");
  assert.equal(res.secure, false);
});

test("TRUST_PROXY_HOPS: acepta 1 y 2 saltos, honra X-Forwarded-Proto y rechaza valores inválidos", async () => {
  assert.equal(parseTrustProxyHops("1"), 1);
  assert.equal(parseTrustProxyHops(1), 1);
  assert.equal(parseTrustProxyHops("2"), 2);
  assert.equal(parseTrustProxyHops(2), 2);

  const appOne = makeApp(1);
  assert.equal(appOne.get("trust proxy"), 1);

  const proxiedHttps = await invoke(appOne, {
    path: "/health",
    headers: {
      "X-Forwarded-For": "203.0.113.45",
      "X-Forwarded-Proto": "https",
    },
    remoteAddress: "172.18.0.2",
  });
  assert.equal(proxiedHttps.status, 200);
  assert.equal(proxiedHttps.ip, "203.0.113.45");
  assert.equal(proxiedHttps.protocol, "https");
  assert.equal(proxiedHttps.secure, true);

  const proxiedHttp = await invoke(appOne, {
    path: "/health",
    headers: {
      "X-Forwarded-For": "203.0.113.45",
      "X-Forwarded-Proto": "http",
    },
    remoteAddress: "172.18.0.2",
  });
  assert.equal(proxiedHttp.protocol, "http");
  assert.equal(proxiedHttp.secure, false);

  // Con hops=1, una IP inyectada por el cliente a la izquierda no suplanta la IP del proxy confiable
  const spoofed = await invoke(appOne, {
    path: "/health",
    headers: { "X-Forwarded-For": "198.51.100.77, 203.0.113.45" },
    remoteAddress: "172.18.0.2",
  });
  assert.equal(spoofed.status, 200);
  assert.equal(spoofed.ip, "203.0.113.45");

  const appTwo = makeApp(2);
  assert.equal(appTwo.get("trust proxy"), 2);
  const twoHops = await invoke(appTwo, {
    path: "/health",
    headers: {
      "X-Forwarded-For": "192.0.2.1, 198.51.100.12, 203.0.113.45",
      "X-Forwarded-Proto": "https",
    },
    remoteAddress: "172.18.0.2",
  });
  assert.equal(twoHops.ip, "198.51.100.12");
  assert.equal(twoHops.protocol, "https");

  for (const invalid of [
    true,
    false,
    "true",
    "false",
    "all",
    "loopback",
    -1,
    "-1",
    3,
    "3",
    1.5,
    "1.5",
    "1 ",
    " 1",
    "abc",
  ]) {
    assert.throws(
      () => parseTrustProxyHops(invalid),
      /TRUST_PROXY_HOPS debe ser un entero entre 0 y 2/,
      `Debe rechazar valor inválido: ${String(invalid)}`,
    );
    assert.throws(
      () => makeApp(invalid),
      /TRUST_PROXY_HOPS debe ser un entero entre 0 y 2/,
    );
  }
});

test("TRUST_PROXY_HOPS=0: ignora X-Forwarded-For suplantado y aplica rate limit por IP de socket", async () => {
  const app = makeApp(0);

  for (let i = 1; i <= 60; i++) {
    const res = await invoke(app, {
      path: `/api/public/v1/lots/${validPublicId}`,
      headers: { "X-Forwarded-For": `203.0.113.${i}` },
      remoteAddress: "127.0.0.1",
    });
    assert.equal(res.status, 200, `Petición ${i} debe ser 200`);
    assert.equal(res.ip, "127.0.0.1");
  }

  const limited = await invoke(app, {
    path: `/api/public/v1/lots/${validPublicId}`,
    headers: { "X-Forwarded-For": "198.51.100.250" },
    remoteAddress: "127.0.0.1",
  });
  assert.equal(limited.status, 429);
  assert.equal(limited.json?.error?.code, "RATE_LIMITED");
});

test("TRUST_PROXY_HOPS=1: separa cuotas por cliente real del proxy y bloquea evasión por spoofing", async () => {
  const app = makeApp(1);

  for (let i = 1; i <= 60; i++) {
    const res = await invoke(app, {
      path: `/api/public/v1/lots/${validPublicId}`,
      headers: { "X-Forwarded-For": "203.0.113.10" },
      remoteAddress: "172.18.0.2",
    });
    assert.equal(res.status, 200, `Cliente A petición ${i} debe ser 200`);
    assert.equal(res.ip, "203.0.113.10");
  }

  const limitedA = await invoke(app, {
    path: `/api/public/v1/lots/${validPublicId}`,
    headers: { "X-Forwarded-For": "203.0.113.10" },
    remoteAddress: "172.18.0.2",
  });
  assert.equal(limitedA.status, 429);
  assert.equal(limitedA.json?.error?.code, "RATE_LIMITED");

  // Evasión inyectando IP falsa a la izquierda: hops=1 sigue evaluando 203.0.113.10 -> 429
  const spoofAttempt = await invoke(app, {
    path: `/api/public/v1/lots/${validPublicId}`,
    headers: { "X-Forwarded-For": "198.51.100.99, 203.0.113.10" },
    remoteAddress: "172.18.0.2",
  });
  assert.equal(spoofAttempt.status, 429);
  assert.equal(spoofAttempt.ip, "203.0.113.10");

  // Otro cliente legítimo detrás del mismo proxy mantiene su cuota independiente -> 200
  const clientB = await invoke(app, {
    path: `/api/public/v1/lots/${validPublicId}`,
    headers: { "X-Forwarded-For": "203.0.113.20" },
    remoteAddress: "172.18.0.2",
  });
  assert.equal(clientB.status, 200);
  assert.equal(clientB.ip, "203.0.113.20");
});
