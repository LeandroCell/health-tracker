import { afterEach, expect, test, vi } from "vitest";
import ChartsPage from "../app/diagramme/page";

afterEach(() => vi.unstubAllEnvs());

const open = () => ChartsPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) });

test("Die Vorschau mit erfundenen Werten gibt es in der echten App nicht", async () => {
  vi.stubEnv("VERCEL_ENV", "production");
  await expect(open()).rejects.toThrow("404");
});

test("In der Vorschau von Vercel und lokal gibt es sie", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  await expect(open()).resolves.toBeTruthy();
});
