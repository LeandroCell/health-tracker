import { afterEach, describe, expect, test } from "vitest";
import { type Period, bounds, localDay, parsePeriod, periodTitle, shiftPeriod, slotsOf } from "./zeitraum";

const today = "2026-12-22"; // ein Dienstag
const berlin = "Europe/Berlin";
const period = (view: Period["view"], day: string): Period => ({ view, day });

describe("Grenzen", () => {
  test.each([
    ["tag", "2026-12-22", "2026-12-22", "2026-12-22"],
    ["woche", "2026-12-22", "2026-12-21", "2026-12-27"],
    ["woche", "2026-12-21", "2026-12-21", "2026-12-27"],
    ["woche", "2026-12-27", "2026-12-21", "2026-12-27"],
    ["woche", "2027-01-01", "2026-12-28", "2027-01-03"],
    ["monat", "2024-02-10", "2024-02-01", "2024-02-29"],
    ["monat", "2026-02-10", "2026-02-01", "2026-02-28"],
    ["monat", "2026-12-31", "2026-12-01", "2026-12-31"],
    ["jahr", "2026-07-04", "2026-01-01", "2026-12-31"],
  ] as const)("%s mit %s geht von %s bis %s", (view, day, first, last) => {
    expect(bounds(period(view, day))).toEqual({ first, last });
  });
});

describe("Vor und zurück", () => {
  test.each([
    ["tag", "2026-03-01", -1, "2026-02-28"],
    ["woche", "2027-01-01", -1, "2026-12-21"],
    ["monat", "2026-03-31", -1, "2026-02-01"],
    ["monat", "2025-12-05", 1, "2026-01-01"],
    ["jahr", "2024-02-29", 1, "2025-01-01"],
  ] as const)("%s ab %s, Schritt %i, beginnt am %s", (view, day, step, first) => {
    expect(bounds(shiftPeriod(period(view, day), step, "2030-01-01")!).first).toBe(first);
  });

  test("in die Zukunft geht es nicht", () => {
    for (const view of ["tag", "woche", "monat", "jahr"] as const) expect(shiftPeriod(period(view, today), 1, today)).toBeNull();
  });

  test("zurück im aktuellen Zeitraum steht wieder heute, nicht dessen erster Tag", () => {
    const before = shiftPeriod(period("woche", today), -1, today)!;
    expect(shiftPeriod(before, 1, today)).toEqual(period("woche", today));
  });

  test("vor 1900 ist Schluss", () => {
    expect(shiftPeriod(period("jahr", "1900-05-05"), -1, today)).toBeNull();
  });
});

describe("Angaben aus der Adresse", () => {
  test("gültige Angaben gelten", () => {
    expect(parsePeriod({ ansicht: "monat", tag: "2026-02-03" }, today)).toEqual(period("monat", "2026-02-03"));
  });

  test("ohne Angaben erscheint die aktuelle Woche", () => {
    expect(parsePeriod({}, today)).toEqual(period("woche", today));
  });

  test.each(["2026-02-30", "2026-13-01", "gestern", "", "26-1-1", "0001-01-01", "2026-12-23", "2026-01-01T00:00"])("ungültiger oder zukünftiger Tag „%s“ wird zu heute", (tag) => {
    expect(parsePeriod({ ansicht: "tag", tag }, today)).toEqual(period("tag", today));
  });

  test("unbekannte oder doppelte Angaben stören nicht", () => {
    expect(parsePeriod({ ansicht: "toString", tag: ["2026-01-01", "2026-01-02"] }, today)).toEqual(period("woche", today));
  });
});

test("Überschriften", () => {
  expect(periodTitle(period("tag", today))).toBe("Dienstag, 22. Dezember 2026");
  expect(periodTitle(period("woche", today))).toMatch(/^21\.\s?–\s?27\. Dezember 2026$/);
  expect(periodTitle(period("woche", "2027-01-01"))).toMatch(/^28\. Dezember 2026\s–\s3\. Januar 2027$/);
  expect(periodTitle(period("monat", today))).toBe("Dezember 2026");
  expect(periodTitle(period("jahr", today))).toBe("2026");
});

describe("Punkte je Ansicht", () => {
  test("Woche, Monat und Jahr", () => {
    const week = slotsOf(period("woche", today), berlin);
    expect(week.map(({ tick }) => tick)).toEqual(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]);
    expect(week[1]).toMatchObject({ key: "2026-12-22", label: "Dienstag, 22. Dezember" });
    expect(slotsOf(period("monat", "2024-02-01"), berlin)).toHaveLength(29);
    const year = slotsOf(period("jahr", today), berlin);
    expect(year).toHaveLength(12);
    expect(year[2]).toMatchObject({ key: "2026-03", label: "März 2026" });
  });

  test("ein gewöhnlicher Tag hat 24 Stunden und beginnt um Mitternacht vor Ort", () => {
    const hours = slotsOf(period("tag", "2026-01-15"), berlin);
    expect(hours).toHaveLength(24);
    expect(hours[0]).toMatchObject({ key: "2026-01-14T23:00:00.000Z", label: "0–1 Uhr", tick: "0 Uhr" });
    expect(hours[23]!.label).toBe("23–24 Uhr");
  });

  test("Zeitumstellung im Frühling: 23 Stunden, 2 Uhr fehlt", () => {
    const labels = slotsOf(period("tag", "2026-03-29"), berlin).map(({ label }) => label);
    expect(labels).toHaveLength(23);
    expect(labels.slice(1, 3)).toEqual(["1–2 Uhr", "3–4 Uhr"]);
  });

  test("Zeitumstellung im Herbst: 25 Stunden, die doppelte ist unterscheidbar", () => {
    const slots = slotsOf(period("tag", "2026-10-25"), berlin);
    expect(slots).toHaveLength(25);
    expect(slots.slice(1, 5).map(({ label }) => label)).toEqual(["1–2 Uhr", "2–3 Uhr (MESZ)", "2–3 Uhr (MEZ)", "3–4 Uhr"]);
    expect(new Set(slots.map(({ key }) => key)).size).toBe(25);
  });

  test("Orte mit halben Stunden Abstand und ohne Mitternacht am Umstellungstag", () => {
    expect(slotsOf(period("tag", "2026-01-15"), "Asia/Kolkata")[0]!.key).toBe("2026-01-14T18:30:00.000Z");
    const cairo = slotsOf(period("tag", "2026-04-24"), "Africa/Cairo");
    expect(cairo).toHaveLength(23);
    expect(cairo[0]!.label).toBe("1–2 Uhr");
  });
});

test("welcher Tag gerade ist, hängt vom Ort ab", () => {
  const instant = new Date("2026-12-22T23:30:00Z");
  expect(localDay(instant, berlin)).toBe("2026-12-23");
  expect(localDay(instant, "UTC")).toBe("2026-12-22");
});

describe("auf Rechnern mit anderer Zeitzone", () => {
  const original = process.env.TZ;
  afterEach(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  test.each(["Pacific/Kiritimati", "America/Los_Angeles", "UTC"])("gleiches Ergebnis in %s", (zone) => {
    process.env.TZ = zone;
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe({ "Pacific/Kiritimati": -840, "America/Los_Angeles": 480, UTC: 0 }[zone]);
    expect(bounds(period("woche", today))).toEqual({ first: "2026-12-21", last: "2026-12-27" });
    expect(periodTitle(period("tag", today))).toBe("Dienstag, 22. Dezember 2026");
    expect(slotsOf(period("tag", "2026-10-25"), berlin)).toHaveLength(25);
  });
});
