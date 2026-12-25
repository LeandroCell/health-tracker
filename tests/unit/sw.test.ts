import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, test, vi } from "vitest";

type Listener = (event: object) => void;

/** Führt public/sw.js mit nachgebildetem `self` aus, so wie der Browser es täte. */
function load(windows: object[] = []) {
  const listeners: Record<string, Listener> = {};
  const self = {
    addEventListener: (type: string, listener: Listener) => (listeners[type] = listener),
    registration: { showNotification: vi.fn(async () => {}) },
    clients: { matchAll: vi.fn(async () => windows), openWindow: vi.fn(async () => null), claim: async () => {} },
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self, URL });
  const dispatch = async (type: string, event: object) => {
    const waits: Promise<unknown>[] = [];
    listeners[type]!(Object.assign(event, { waitUntil: (promise: Promise<unknown>) => waits.push(promise) }));
    expect(waits).toHaveLength(1);
    await Promise.all(waits);
  };
  return { self, dispatch };
}

test("eine Mitteilung zeigt immer denselben Text, ohne Werte und ohne den Inhalt zu lesen", async () => {
  const { self, dispatch } = load();
  await dispatch("push", { get data() { throw new Error("Der Inhalt wurde gelesen"); } });
  expect(self.registration.showNotification.mock.calls).toEqual([
    ["Zeit für deinen Eintrag", { body: "Tippe hier, um dein Tagebuch zu öffnen.", icon: "/symbole/app-192.png", tag: "erinnerung" }],
  ]);
});

test("Antippen holt ein offenes Fenster nach vorn und öffnet dort das Tagebuch", async () => {
  const open = { url: "https://app.test/konto", focus: vi.fn(async () => open), navigate: vi.fn(async () => open) };
  const { self, dispatch } = load([open]);
  const notification = { close: vi.fn() };
  await dispatch("notificationclick", { notification });
  expect(notification.close).toHaveBeenCalled();
  expect(open.focus).toHaveBeenCalled();
  expect(open.navigate).toHaveBeenCalledWith("/tagebuch");
  expect(self.clients.openWindow).not.toHaveBeenCalled();
});

test("ist das Tagebuch schon offen, wird es nicht neu geladen, sonst ginge ein angefangener Eintrag verloren", async () => {
  for (const url of ["https://app.test/tagebuch", "https://app.test/tagebuch/uebungen?x=1"]) {
    const open = { url, focus: vi.fn(async () => open), navigate: vi.fn(async () => open) };
    const { self, dispatch } = load([open]);
    await dispatch("notificationclick", { notification: { close: vi.fn() } });
    expect(open.focus).toHaveBeenCalled();
    expect(open.navigate).not.toHaveBeenCalled();
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  }
});

test("ohne offenes Fenster öffnet Antippen ein neues mit dem Tagebuch", async () => {
  const { self, dispatch } = load();
  const notification = { close: vi.fn() };
  await dispatch("notificationclick", { notification });
  expect(notification.close).toHaveBeenCalled();
  expect(self.clients.openWindow).toHaveBeenCalledWith("/tagebuch");
});
