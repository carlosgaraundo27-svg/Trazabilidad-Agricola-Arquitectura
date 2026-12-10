import { test, expect } from "@playwright/test";
import { connectDatabase } from "../../server/db.js";
import { compose } from "../../server/composition.js";
import { ids } from "../../scripts/seed.js";
import {
  formatParcelName,
  formatProducerName,
} from "../../web/displayFormat.js";

// PNG transparente 1x1 válido para aislar las pruebas funcionales de selección
// de la disponibilidad externa de tile.openstreetmap.org.
const MOCK_TILE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

async function openSessionAs(page, baseURL, email) {
  const db = await connectDatabase();
  let token;
  try {
    const services = compose(db);
    token = (await services.access.login(email, process.env.DEMO_PASSWORD))
      .token;
  } finally {
    await db.close();
  }
  await page.context().clearCookies();
  await page.context().addCookies([
    {
      name: "session",
      value: token,
      url: new URL("/api/v1", baseURL).toString(),
      httpOnly: true,
      sameSite: "Strict",
    },
  ]);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Cerrar sesión" }),
  ).toBeVisible();
}

test("GEO-01: selector interactivo, persistencia, módulos autorizados, CSP y privacidad QR", async ({
  page,
  baseURL,
}) => {
  const pageErrors = [];
  const cspViolations = [];
  const externalRequests = [];
  let parcelPostCount = 0;

  page.on("pageerror", (err) => pageErrors.push(err.message));
  await page.addInitScript(() => {
    window.__trazaCspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.__trazaCspViolations.push({
        blockedURI: event.blockedURI,
        violatedDirective: event.violatedDirective,
      });
    });
  });

  await page.route("https://tile.openstreetmap.org/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: MOCK_TILE_PNG,
    });
  });

  page.on("request", (req) => {
    const url = req.url();
    if (url.endsWith("/api/v1/parcels") && req.method() === "POST") {
      parcelPostCount += 1;
    }
    if (
      /^https?:\/\//.test(url) &&
      !url.startsWith("http://127.0.0.1") &&
      !url.startsWith("http://localhost") &&
      !url.startsWith("https://tile.openstreetmap.org/")
    ) {
      externalRequests.push(url);
    }
  });

  const suffix = crypto.randomUUID().slice(0, 8);
  const producerName = "Productor Geo " + suffix;
  const parcelName = "Parcela Ayacucho " + suffix;

  await openSessionAs(page, baseURL, "admin@example.test");

  // 1. Crear productor
  await page
    .getByLabel("Nombre del productor", { exact: true })
    .fill(producerName);
  await page.getByRole("button", { name: "Guardar productor" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: producerName }),
  ).toContainText(producerName);

  // 2. Verificar estado inicial del selector: sin selección, sin auto-guardado, botón deshabilitado
  await expect(
    page.getByText("Seleccionar ubicación de la parcela"),
  ).toBeVisible();
  await expect(page.getByTestId("parcel-location-status")).toHaveText(
    "Sin ubicación seleccionada",
  );
  await expect(
    page.getByText(
      "Haz clic sobre el mapa para seleccionar la ubicación de tu parcela.",
    ),
  ).toBeVisible();
  await expect(page.getByLabel("Latitud")).toHaveValue("");
  await expect(page.getByLabel("Longitud")).toHaveValue("");
  const saveParcelBtn = page.getByRole("button", { name: "Guardar parcela" });
  await expect(saveParcelBtn).toBeDisabled();

  // Esperar a que el contenedor real de Leaflet esté montado
  const leafletContainer = page.locator(
    '[data-testid="parcel-map-canvas"] .leaflet-container',
  );
  await expect(leafletContainer).toBeVisible();

  await page
    .getByLabel("Productor de la parcela")
    .selectOption({ label: formatProducerName(producerName) });
  await page.getByLabel("Nombre de la parcela").fill(parcelName);

  // 3. Primer clic sobre el mapa: coloca marcador y actualiza coordenadas sin POST al backend
  await leafletContainer.scrollIntoViewIfNeeded();
  const box = await leafletContainer.boundingBox();
  expect(box).not.toBeNull();
  await leafletContainer.click({
    position: {
      x: Math.round(box.width * 0.45),
      y: Math.round(box.height * 0.45),
    },
  });

  await expect(page.getByTestId("parcel-location-status")).toHaveText(
    "Ubicación seleccionada",
  );
  const marker = page.locator(
    '[data-testid="parcel-map-canvas"] .traza-map-pin',
  );
  await expect(marker).toHaveCount(1);
  const firstLat = await page.getByLabel("Latitud").inputValue();
  const firstLng = await page.getByLabel("Longitud").inputValue();
  expect(firstLat).toMatch(/^-?\d+\.\d{6}$/);
  expect(firstLng).toMatch(/^-?\d+\.\d{6}$/);
  expect(parcelPostCount).toBe(0);
  await expect(saveParcelBtn).toBeEnabled();

  // 4. Segundo clic sobre el mapa: mueve marcador y cambia coordenadas
  await leafletContainer.click({
    position: {
      x: Math.round(box.width * 0.65),
      y: Math.round(box.height * 0.6),
    },
  });
  const secondLat = await page.getByLabel("Latitud").inputValue();
  const secondLng = await page.getByLabel("Longitud").inputValue();
  expect(secondLat).not.toBe(firstLat);
  expect(secondLng).not.toBe(firstLng);
  expect(parcelPostCount).toBe(0);

  // 5. Arrastrar marcador: actualiza coordenadas
  await marker.scrollIntoViewIfNeeded();
  const markerBox = await marker.boundingBox();
  expect(markerBox).not.toBeNull();
  await page.mouse.move(
    markerBox.x + markerBox.width / 2,
    markerBox.y + markerBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    markerBox.x + markerBox.width / 2 + 40,
    markerBox.y + markerBox.height / 2 - 25,
    { steps: 6 },
  );
  await page.mouse.up();
  const draggedLat = await page.getByLabel("Latitud").inputValue();
  const draggedLng = await page.getByLabel("Longitud").inputValue();
  expect(draggedLat).not.toBe(secondLat);
  expect(draggedLng).not.toBe(secondLng);
  expect(parcelPostCount).toBe(0);

  // 6. Limpiar ubicación: elimina marcador, vacía coordenadas y deshabilita Guardar parcela
  await page.getByRole("button", { name: "Limpiar ubicación" }).click();
  await expect(page.getByTestId("parcel-location-status")).toHaveText(
    "Sin ubicación seleccionada",
  );
  await expect(marker).toHaveCount(0);
  await expect(page.getByLabel("Latitud")).toHaveValue("");
  await expect(page.getByLabel("Longitud")).toHaveValue("");
  await expect(saveParcelBtn).toBeDisabled();

  // 7. Geolocalización opcional: primero denegada, luego aceptada
  await page.evaluate(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition(_ok, err) {
          err({ code: 1 });
        },
        watchPosition() {
          throw new Error("watchPosition no debe invocarse");
        },
      },
    });
  });
  await page.getByRole("button", { name: "Usar mi ubicación" }).click();
  await expect(page.getByText(/Permiso de ubicación denegado/i)).toBeVisible();
  await expect(saveParcelBtn).toBeDisabled();

  await page.evaluate(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition(ok) {
          ok({
            coords: { latitude: -13.1631419, longitude: -74.2235642 },
          });
        },
        watchPosition() {
          throw new Error("watchPosition no debe invocarse");
        },
      },
    });
  });
  await page.getByRole("button", { name: "Usar mi ubicación" }).click();
  await expect(page.getByLabel("Latitud")).toHaveValue("-13.163142");
  await expect(page.getByLabel("Longitud")).toHaveValue("-74.223564");
  await expect(saveParcelBtn).toBeEnabled();

  await page.getByTestId("parcel-location-picker").scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "test-results/geo01-admin-picker.png",
    fullPage: false,
  });

  // 8. Guardar parcela y verificar persistencia real en /parcels
  const createRespPromise = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/parcels") && r.request().method() === "POST",
  );
  await saveParcelBtn.click();
  const createResp = await createRespPromise;
  expect(createResp.status()).toBe(201);
  const createdParcel = await createResp.json();
  expect(createdParcel.latitude).toBeCloseTo(-13.163142, 6);
  expect(createdParcel.longitude).toBeCloseTo(-74.223564, 6);
  expect(parcelPostCount).toBe(1);

  await expect(
    page.getByRole("status").filter({ hasText: parcelName }),
  ).toContainText(parcelName);

  // Verificar fila en tabla con coordenadas compactas y acción Ver mapa
  const parcelRow = page.locator("tr", { hasText: parcelName });
  await expect(parcelRow).toContainText("-13.163142, -74.223564");
  await parcelRow.getByRole("button", { name: "Ver mapa" }).click();
  await expect(page.getByTestId("parcel-preview-map")).toBeVisible();

  // Abrir mapa general de parcelas autorizadas
  await page.getByRole("button", { name: "Ver mapa general" }).click();
  await expect(page.getByTestId("parcel-overview-map")).toBeVisible();
  await page.getByTestId("parcel-overview-map").scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "test-results/geo01-admin-overview.png",
    fullPage: false,
  });

  // Asignar parcela al recolector de prueba para validar Harvest y Acopio
  const db = await connectDatabase();
  try {
    await db.query("INSERT INTO access.parcel_assignments VALUES($1,$2,$3)", [
      ids.collector,
      createdParcel.id,
      ids.org,
    ]);
  } finally {
    await db.close();
  }

  // 9. Cosecha (Harvest): seleccionar parcela muestra ubicación y cambia al cambiar parcela; POST /pre-lots no envía lat/lng
  await openSessionAs(page, baseURL, "campo@example.test");

  await page
    .getByRole("combobox", { name: "Productor", exact: true })
    .selectOption({ label: formatProducerName(producerName) });
  await page
    .getByLabel("Parcela asignada")
    .selectOption({ label: formatParcelName(parcelName) });

  const harvestLocation = page.getByTestId("parcel-location-summary");
  await expect(harvestLocation).toContainText("-13.163142, -74.223564");
  await harvestLocation.getByRole("button", { name: "Ver ubicación" }).click();
  await expect(page.getByTestId("parcel-preview-map")).toBeVisible();
  await harvestLocation.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "test-results/geo01-harvest-location.png",
    fullPage: false,
  });

  // Cambiar a otra parcela asignada y verificar que cambia la ubicación
  await page
    .getByRole("combobox", { name: "Productor", exact: true })
    .selectOption({
      label: formatProducerName("Productora ficticia Ana del Valle"),
    });
  await page
    .getByLabel("Parcela asignada")
    .selectOption({ label: formatParcelName("Parcela demo Norte") });
  await expect(page.getByTestId("parcel-location-summary")).toContainText(
    "-12.100000, -76.900000",
  );

  // Volver a la parcela recién creada y registrar pre-lote verificando que no envía coordenadas extra
  await page
    .getByRole("combobox", { name: "Productor", exact: true })
    .selectOption({ label: formatProducerName(producerName) });
  await page
    .getByLabel("Parcela asignada")
    .selectOption({ label: formatParcelName(parcelName) });
  await page.getByLabel("Fecha y hora de cosecha").fill("2026-01-02T09:15");
  await page.getByLabel("Cantidad declarada").fill("85.000");
  await page
    .getByRole("combobox", { name: "Unidad", exact: true })
    .selectOption("kg");

  const preLotReqPromise = page.waitForRequest(
    (r) => r.url().endsWith("/api/v1/pre-lots") && r.method() === "POST",
  );
  await page
    .getByRole("button", { name: "Registrar pre-lote", exact: true })
    .click();
  const preLotReq = await preLotReqPromise;
  const preLotBody = preLotReq.postDataJSON();
  expect(preLotBody.parcelId).toBe(createdParcel.id);
  expect("latitude" in preLotBody).toBe(false);
  expect("longitude" in preLotBody).toBe(false);
  await expect(
    page.getByRole("heading", { name: "Pre-lote registrado" }),
  ).toBeVisible();
  const preLotId = await page.getByTestId("prelot-id").textContent();

  // 10. Acopio (ReceiptForm + Lots): seleccionar pre-lote muestra ubicación exacta del origen
  await openSessionAs(page, baseURL, "acopio@example.test");
  await page.getByRole("button", { name: "Acopio" }).click();
  await page.locator("#receipt-prelot").selectOption(preLotId);

  const intakeOriginSummary = page.locator(".origin-summary");
  await expect(intakeOriginSummary).toContainText(
    formatProducerName(producerName),
  );
  await expect(intakeOriginSummary).toContainText(formatParcelName(parcelName));
  await expect(intakeOriginSummary).toContainText("-13.163142, -74.223564");
  await intakeOriginSummary
    .getByRole("button", { name: "Ver ubicación" })
    .click();
  await expect(page.getByTestId("parcel-preview-map")).toBeVisible();
  await intakeOriginSummary.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: "test-results/geo01-intake-origin.png",
    fullPage: false,
  });

  // 11. Aislamiento entre organizaciones: otro@example.test no ve la parcela creada
  await openSessionAs(page, baseURL, "otro@example.test");
  const otherParcels = await page.evaluate(async () => {
    const res = await fetch("/api/v1/parcels", { credentials: "same-origin" });
    return { status: res.status, body: await res.json() };
  });
  expect(otherParcels.status).toBe(200);
  expect(otherParcels.body.items.some((p) => p.id === createdParcel.id)).toBe(
    false,
  );

  // 12. Verificar cero errores de página, cero violaciones CSP y cero llamadas a servicios de geocodificación
  const recordedCsp = await page.evaluate(() => window.__trazaCspViolations);
  cspViolations.push(...recordedCsp);
  expect(pageErrors).toEqual([]);
  expect(cspViolations).toEqual([]);
  expect(externalRequests).toEqual([]);
});
