import { Router } from "express";
import SwaggerParser from "@apidevtools/swagger-parser";

// Comparador de solo lectura entre las rutas registradas por createApp() y el
// contrato OpenAPI. No abre sockets ni toca producción: observa la pila de
// Express tal como queda tras construir la aplicación con servicios vacíos.

const METHODS = ["get", "post", "put", "patch", "delete"];
const PARAM = "{}";

export function normalizeExpressPath(path) {
  if (typeof path !== "string")
    throw new Error("Ruta Express no textual no soportada por el test.");
  return segmentsOf(path, (segment) => {
    if (/^:[A-Za-z_][A-Za-z0-9_]*$/.test(segment))
      return { param: segment.slice(1) };
    if (/[:*(){}?+\\]/.test(segment))
      throw new Error("Segmento Express no soportado: " + segment);
    return { literal: segment };
  });
}

export function normalizeOpenApiPath(path) {
  return segmentsOf(path, (segment) => {
    const match = /^\{([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(segment);
    if (match) return { param: match[1] };
    if (/[{}]/.test(segment))
      throw new Error("Segmento OpenAPI no soportado: " + segment);
    return { literal: segment };
  });
}

function segmentsOf(path, classify) {
  const parts = path.split("/").filter(Boolean).map(classify);
  return {
    key: "/" + parts.map((p) => (p.param ? PARAM : p.literal)).join("/"),
    params: parts.filter((p) => p.param).map((p) => p.param),
  };
}

function joinPath(prefix, path) {
  return ("/" + prefix + "/" + path)
    .replace(/\/+/g, "/")
    .replace(/(.)\/$/, "$1");
}

// Registra la ruta de montaje de cada app.use/router.use mientras se construye
// la aplicación: Express 5 no conserva ese texto en la capa.
export function buildAppWithRecorder(build) {
  const proto = Router.prototype;
  const original = proto.use;
  proto.use = function recordingUse(...args) {
    const before = this.stack.length;
    const result = original.apply(this, args);
    const first = args[0];
    const onlyHandlers = (value) =>
      typeof value === "function" ||
      (Array.isArray(value) && value.every(onlyHandlers));
    if (typeof first !== "string" && !onlyHandlers(first))
      throw new Error("Ruta de montaje no textual no soportada por el test.");
    const mountPath = typeof first === "string" ? first : "/";
    for (const layer of this.stack.slice(before)) layer.mountPath = mountPath;
    return result;
  };
  try {
    return build();
  } finally {
    proto.use = original;
  }
}

export function collectExpressOperations(app) {
  const operations = [];
  const walk = (stack, prefix) => {
    for (const layer of stack) {
      if (layer.route) {
        for (const method of Object.keys(layer.route.methods)) {
          if (!METHODS.includes(method)) continue;
          const full = joinPath(prefix, layer.route.path);
          operations.push({
            method,
            ...normalizeExpressPath(full),
            expressPath: full,
          });
        }
      } else if (Array.isArray(layer.handle?.stack)) {
        if (typeof layer.mountPath !== "string")
          throw new Error("Router montado sin ruta registrada.");
        walk(layer.handle.stack, joinPath(prefix, layer.mountPath));
      }
    }
  };
  walk(app.router.stack, "/");
  return operations;
}

export function collectOpenApiOperations(document) {
  const operations = [];
  for (const [path, item] of Object.entries(document.paths)) {
    for (const method of Object.keys(item)) {
      if (!METHODS.includes(method)) continue;
      operations.push({
        method,
        ...normalizeOpenApiPath(path),
        openApiPath: path,
        operation: item[method],
      });
    }
  }
  return operations;
}

const label = (o) => o.method.toUpperCase() + " " + o.key;

export function compareOperations(codeOps, docOps) {
  const code = new Map(codeOps.map((o) => [label(o), o]));
  const doc = new Map(docOps.map((o) => [label(o), o]));
  const methodsByPath = (ops) => {
    const map = new Map();
    for (const o of ops)
      map.set(o.key, [...(map.get(o.key) ?? []), o.method].sort());
    return map;
  };
  const codeMethods = methodsByPath(codeOps);
  const docMethods = methodsByPath(docOps);
  const methodMismatches = [...codeMethods]
    .filter(([key]) => docMethods.has(key))
    .filter(([key, methods]) => methods.join() !== docMethods.get(key).join())
    .map(([key, methods]) => ({
      path: key,
      code: methods,
      documented: docMethods.get(key),
    }));
  const parameterIssues = [];
  const parameterNameDifferences = [];
  for (const [name, d] of doc) {
    const c = code.get(name);
    if (!c) continue;
    const declared = (d.operation.parameters ?? []).filter(
      (p) => p.in === "path",
    );
    const declaredNames = declared.map((p) => p.name);
    if (
      declared.length !== c.params.length ||
      declared.some((p) => p.required !== true) ||
      d.params.some((p) => !declaredNames.includes(p))
    )
      parameterIssues.push({
        operation: name,
        code: c.params,
        documented: declaredNames,
      });
    if (c.params.join() !== d.params.join())
      parameterNameDifferences.push({
        operation: name,
        code: c.params,
        documented: d.params,
      });
  }
  return {
    missingInDocumentation: [...code.keys()].filter((k) => !doc.has(k)).sort(),
    missingInImplementation: [...doc.keys()].filter((k) => !code.has(k)).sort(),
    methodMismatches,
    parameterIssues,
    parameterNameDifferences,
  };
}

const isRequest = (o) => o.key.startsWith("/api/v1/");
const isLogin = (o) => o.method === "post" && o.key === "/api/v1/auth/login";

export async function inspectSchemas(document, docOps) {
  const resolved = await SwaggerParser.dereference(structuredClone(document));
  const issues = [];
  for (const o of docOps) {
    const operation = resolved.paths[o.openApiPath][o.method];
    const name = label(o);
    const responses = Object.entries(operation.responses ?? {});
    const success = responses.filter(([status]) => /^2\d\d$/.test(status));
    if (!success.length) issues.push(name + ": sin respuesta 2xx");
    for (const [status, response] of responses) {
      for (const [type, media] of Object.entries(response.content ?? {}))
        if (!media.schema) issues.push(`${name} ${status} ${type}: sin schema`);
      if (/^2\d\d$/.test(status) && status !== "204" && !response.content)
        issues.push(`${name} ${status}: respuesta de �xito sin contenido`);
    }
    for (const [type, media] of Object.entries(
      operation.requestBody?.content ?? {},
    ))
      if (!media.schema) issues.push(`${name} body ${type}: sin schema`);
    const security = operation.security ?? resolved.security ?? [];
    const hasSession = security.some((s) => "sessionCookie" in s);
    if (isRequest(o) && !isLogin(o) && !hasSession)
      issues.push(name + ": falta sessionCookie (autenticación)");
    if (isLogin(o) && hasSession)
      issues.push(name + ": login no debe exigir sesión");
    if (!isRequest(o) && hasSession)
      issues.push(name + ": ruta pública declara sessionCookie");
    const csrf = (operation.parameters ?? []).some(
      (p) => p.in === "header" && p.name === "X-CSRF-Token" && p.required,
    );
    if (isRequest(o) && !isLogin(o) && o.method !== "get" && !csrf)
      issues.push(name + ": falta X-CSRF-Token obligatorio");
  }
  return { issues, resolved };
}

// Ejecuta el manejador de errores real con petición/respuesta simuladas.
export function runErrorHandler(app, error, requestId) {
  const layer = app.router.stack.findLast(
    (l) => typeof l.handle === "function" && l.handle.length === 4,
  );
  const result = { status: undefined, body: undefined };
  const res = {
    status(code) {
      result.status = code;
      return this;
    },
    json(body) {
      result.body = body;
      return this;
    },
  };
  layer.handle(error, { requestId, method: "GET" }, res, () => {});
  return result;
}
