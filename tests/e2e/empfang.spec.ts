import { expect, test } from "@playwright/test";

test("Empfang ist erreichbar und lehnt Anfragen ohne Schlüssel ab", async ({ request }) => {
  const response = await request.post("/api/ingest", { data: {} });
  expect(response.status()).toBe(401);
  expect((await response.json()).error.code).toBe("UNAUTHORIZED");
  expect(response.headers()["cache-control"]).toBe("no-store");
});

test("Empfang gibt beim Aufrufen im Browser nichts preis", async ({ request }) => {
  expect((await request.get("/api/ingest")).status()).toBe(405);
});

test("Auch die Frage nach fehlenden Tagen braucht den Schlüssel", async ({ request }) => {
  const response = await request.get("/api/ingest/next?timeZone=Europe/Berlin");
  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toBe("no-store");
});
