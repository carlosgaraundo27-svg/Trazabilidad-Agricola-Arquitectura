import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { createApp } from "../../server/http.js";
import { AppError } from "../../server/shared/errors.js";
import {
  buildAppWithRecorder,
  collectExpressOperations,
  collectOpenApiOperations,
  compareOperations,
  inspectSchemas,
  normalizeExpressPath,
  normalizeOpenApiPath,
  runErrorHandler,
} from "../support/openapi-contract.js";

// Alcance: correspondencia de rutas y métodos HTTP, parámetros de ruta, forma
// estructural del contrato (2xx, schemas presentes, sesión y CSRF) y sobre de
// error real. NO compara cuerpos de respuesta reales, schemas de petición,
// parámetros de consulta ni cabeceras como Idempotency-Key; eso depende de las
// pruebas de integración.
// Sin red, sin PostgreSQL y sin sockets: createApp solo registra rutas y los
// servicios no se invocan. No usa el dispositivo ni el túnel del ensayo móvil.
const document = JSON.parse(
  await readFile("docs/03-diseno-de-software/openapi.json", "utf8"),
);
const app = buildAppWithRecorder(() =>
  createApp({ services: {}, db: {}, log: () => {} }),
);
const codeOps = collectExpressOperations(app);
const docOps = collectOpenApiOperations(document);
// Única ruta no-API: entrega del shell de la SPA (dist/index.html).
// Excluida de forma explícita; cualquier otra ruta sin documentar falla.
const NON_API_ROUTES = ["GET /"];
const comparison = compareOperations(codeOps, docOps);
comparison.missingInDocumentation = comparison.missingInDocumentation.filter(
  (name) => !NON_API_ROUTES.includes(name),
);

test("los parámetros dinámicos no se confunden con segmentos literales", () => {
  const dynamic = normalizeExpressPath("/api/v1/lots/:id");
  assert.equal(dynamic.key, "/api/v1/lots/{}");
  assert.equal(
    dynamic.key,
    normalizeOpenApiPath("/api/v1/lots/{codigoLote}").key,
  );
  assert.deepEqual(dynamic.params, ["id"]);
  assert.notEqual(
    normalizeExpressPath("/api/v1/lots/:id").key,
    normalizeOpenApiPath("/api/v1/lots/mine").key,
  );
  assert.notEqual(
    normalizeExpressPath("/api/v1/lots").key,
    normalizeOpenApiPath("/api/v1/lots/{id}").key,
  );
  assert.throws(() => normalizeExpressPath("/api/v1/a*"));
  assert.throws(() => normalizeOpenApiPath("/api/v1/a{id}b"));
});

test("el comparador detecta omisiones, sobrantes, métodos y parámetros", () => {
  const code = [
    { method: "get", key: "/a/{}", params: ["id"] },
    { method: "post", key: "/a/{}", params: ["id"] },
    { method: "get", key: "/only-code", params: [] },
  ];
  const doc = [
    {
      method: "get",
      key: "/a/{}",
      params: ["id"],
      operation: { parameters: [] },
    },
    { method: "get", key: "/only-doc", params: [], operation: {} },
  ];
  const found = compareOperations(code, doc);
  assert.deepEqual(found.missingInDocumentation, [
    "GET /only-code",
    "POST /a/{}",
  ]);
  assert.deepEqual(found.missingInImplementation, ["GET /only-doc"]);
  assert.deepEqual(found.methodMismatches, [
    { path: "/a/{}", code: ["get", "post"], documented: ["get"] },
  ]);
  assert.equal(found.parameterIssues.length, 1);
});

test("el recolector observa rutas montadas reales", () => {
  const keys = codeOps.map((o) => o.method.toUpperCase() + " " + o.key);
  for (const expected of [
    "POST /api/v1/auth/login",
    "GET /api/public/v1/lots/{}",
    "GET /health",
    "GET /q/{}",
    "POST /api/v1/shipments/{}/departure",
    "PUT /api/v1/sync/pre-lots/{}",
  ])
    assert.ok(keys.includes(expected), expected);
  assert.equal(codeOps.length, docOps.length + NON_API_ROUTES.length);
});

test("cada endpoint implementado está documentado", (t) => {
  t.diagnostic("implementados=" + codeOps.length);
  assert.deepEqual(comparison.missingInDocumentation, []);
});

test("cada ruta documentada tiene implementación real", (t) => {
  t.diagnostic("documentadas=" + docOps.length);
  assert.deepEqual(comparison.missingInImplementation, []);
});

test("métodos HTTP y parámetros de ruta coinciden con el contrato", (t) => {
  t.diagnostic(
    "nombres de parámetro distintos (informativo): " +
      JSON.stringify(comparison.parameterNameDifferences),
  );
  assert.deepEqual(comparison.methodMismatches, []);
  assert.deepEqual(comparison.parameterIssues, []);
});

test("estructura del contrato: 2xx, schemas presentes, sesión y CSRF declarados (sin comparar cuerpos reales)", async () => {
  const { issues } = await inspectSchemas(document, docOps);
  assert.deepEqual(issues, []);
});

test("el sobre de error real coincide con el schema Error y sus códigos", () => {
  const schema = document.components.schemas.Error;
  const requestId = crypto.randomUUID();
  const zodError = (() => {
    try {
      z.string().parse(1);
    } catch (e) {
      return e;
    }
  })();
  const cases = [
    [new AppError(409, "CONFLICT", "Conflicto."), 409],
    [zodError, 422],
    [{ type: "entity.parse.failed" }, 400],
    [{ type: "entity.too.large" }, 413],
    [new Error("fallo interno"), 500],
  ];
  for (const [error, status] of cases) {
    const found = runErrorHandler(app, error, requestId);
    assert.equal(found.status, status);
    assert.deepEqual(Object.keys(found.body), Object.keys(schema.properties));
    assert.deepEqual(
      Object.keys(found.body.error).sort(),
      Object.keys(schema.properties.error.properties).sort(),
    );
    assert.equal(found.body.error.requestId, requestId);
    assert.equal(typeof found.body.error.code, "string");
    assert.equal(typeof found.body.error.message, "string");
  }
  // 400/413/422 provienen del analizador JSON global y de zod: aplican a las
  // operaciones con cuerpo. 500 aplica a toda operación autenticada de la API.
  for (const o of docOps.filter((x) => x.key.startsWith("/api/v1/")))
    for (const status of o.operation.requestBody
      ? ["400", "413", "422", "500"]
      : ["500"])
      assert.ok(
        o.operation.responses[status],
        o.method + " " + o.openApiPath + " sin " + status,
      );
});
