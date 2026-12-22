import type { SetAllCookies } from "@supabase/ssr";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createAuthClient } from "../../konto/supabase";

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://test.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** Meldet eine erfundene Person an und gibt die Cookies zurück, die dabei entstehen. */
async function signInOn(host: string | null) {
  const expires_at = Math.floor(Date.now() / 1000) + 3600;
  const access_token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: "a", exp: expires_at })}.${part({})}`;
  vi.stubGlobal("fetch", async (_: unknown, init?: RequestInit) => {
    if (!init?.signal) throw new Error("Aufruf ohne Zeitlimit");
    return Response.json({ access_token, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at, user: { id: "a", factors: [] } });
  });
  const written: Parameters<SetAllCookies>[0] = [];
  const { auth } = createAuthClient(host, () => [], (list) => void written.push(...list));
  expect((await auth.signInWithPassword({ email: "a@example.test", password: "x" })).error).toBeNull();
  return written.filter(({ value }) => value);
}

test.each([
  ["health-tracker.example", true],
  ["localhost.fremd.example", true],
  [null, true],
  ["localhost:3000", false],
])("Cookies gehen nur auf dem eigenen Rechner ohne HTTPS: %s", async (host, secure) => {
  const cookies = await signInOn(host);
  expect(cookies.length).toBeGreaterThan(0);
  for (const { options } of cookies) expect(options).toMatchObject({ secure, httpOnly: true, sameSite: "lax", maxAge: 30 * 24 * 60 * 60 });
});

test("ohne Einrichtung gibt es keine Verbindung", () => {
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
  expect(() => createAuthClient("localhost", () => [], () => {})).toThrow("fehlt");
});
