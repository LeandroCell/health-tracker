import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseIngest, splitMetrics } from "../empfang/pruefen";
import { parseSamples, sleepOf } from "../empfang/messungen";
import { toPlist } from "./bausteine.mjs";
import { build as buildRead } from "./health-lesen.mjs";
import { ADDRESS, build, NUMBER_PATTERN } from "./health-senden.mjs";
import { CATEGORIES, QUANTITIES } from "./health-werte.mjs";
import { run, type Sample, type Sent } from "./nachbau";

// Alle Werte sind erfunden.
const now = new Date(2026, 0, 16, 7, 30);
const at = (day: number, hour: number, minute = 0) => new Date(2026, 0, day, hour, minute);
const sample = (type: string, start: Date, value: string | number, source = "Apple Watch von Test", end = start): Sample =>
  ({ type, start, end, value, source });
const iso = (date: Date) => date.toISOString().replace(".000", "");
const KEY = `ht_${"a1-_".repeat(10)}abc`;
const steps = [
  sample("Steps", at(15, 8), 5000), sample("Steps", at(15, 18), 3000),
  sample("Steps", at(15, 8), 4100, "iPhone von Test"), sample("Steps", at(16, 0), 900),
];
const heart = [
  sample("Resting Heart Rate", at(15, 0), 54), sample("Resting Heart Rate", at(16, 0), 99),
  sample("Heart Rate Variability", at(15, 3), 60.5), sample("Heart Rate Variability", at(15, 20), 64),
];
const sleep = [
  sample("Sleep", at(14, 22, 30), "Im Bett", undefined, at(15, 7)),
  sample("Sleep", at(14, 23), "Kern", undefined, at(15, 2)),
  sample("Sleep", at(15, 2), "Wach", undefined, at(15, 2, 20)),
  sample("Sleep", at(15, 2, 20), "Tief", undefined, at(15, 6)),
  sample("Sleep", at(15, 23), "Kern", undefined, at(16, 6)),
];
const all = [...steps, ...heart, ...sleep];
const metrics = (sent: Sent[]) => sent.flatMap((s) => JSON.parse(s.body).dailyMetrics);

describe("Kurzbefehl „Health senden“", () => {
  it("schickt die vier Werte von gestern in einer Form, die der Empfang annimmt", () => {
    const { sent, notes, stopped } = run(build(), { now, samples: all, key: KEY });
    expect(stopped).toBe("");
    expect(notes).toEqual([]);
    expect(metrics(sent)).toEqual([
      { day: "2026-01-15", metric: "steps", value: 8000 },
      { day: "2026-01-15", metric: "resting_hr", value: 54 },
      { day: "2026-01-15", metric: "hrv_sdnn", value: 62.25 },
      { day: "2026-01-15", metric: "sleep_minutes", value: 400 },
    ]);
    for (const { url, headers, body } of sent) {
      expect(url).toBe(ADDRESS);
      expect(headers.Authorization).toBe(`Bearer ${KEY}`);
      const parsed = parseIngest(JSON.parse(body));
      if ("error" in parsed) throw new Error(parsed.error);
      expect(splitMetrics(parsed.data, now).rejected).toEqual([]);
    }
  });

  it("zeigt in „Health lesen“ dieselben Zahlen", () => {
    expect(run(buildRead(), { now, samples: all }).shown).toBe(
      "Gestern\n\nSchritte: 8000\nRuhepuls: 54\nHRV (ms): 62.25\nSchlaf (Minuten): 400",
    );
  });

  it("schickt den Rest, wenn Schlafdaten fehlen", () => {
    const { sent, stopped } = run(build(), { now, samples: [...steps, ...heart], key: KEY });
    expect(metrics(sent).map((m) => m.metric)).toEqual(["steps", "resting_hr", "hrv_sdnn"]);
    expect(stopped).toBe("Keine Daten: Sleep");
  });

  it("lässt fehlende Werte weg, statt eine 0 zu senden", () => {
    const { sent } = run(build(), { now, samples: [...steps, ...sleep], key: KEY });
    expect(metrics(sent).map((m) => m.metric)).toEqual(["steps", "sleep_minutes"]);
    const otherNight = run(build(), { now, samples: [...steps, ...heart, sleep.at(-1)!], key: KEY });
    expect(otherNight.sent).toHaveLength(1);
  });

  it("zählt an beiden Zeitumstellungen die wirkliche Schlafdauer", () => {
    for (const [month, day, minutes] of [[2, 29, 420], [9, 25, 540]] as const) {
      const night = sample("Sleep", new Date(2026, month, day - 1, 23), "Kern", undefined, new Date(2026, month, day, 7));
      const { sent } = run(build(), {
        now: new Date(2026, month, day + 1, 9), key: KEY,
        samples: [sample("Steps", new Date(2026, month, day, 12), 10), night],
      });
      const expected = (+night.end - +night.start) / 60_000;
      if (Intl.DateTimeFormat().resolvedOptions().timeZone === "Europe/Berlin") expect(expected).toBe(minutes);
      expect(metrics(sent).at(-1).value).toBe(expected);
    }
  });

  it("schickt genau den Text aus dem Schlüsselfeld", () => {
    const { sent } = run(build(), { now, samples: all, key: "ht_kurz" });
    expect(sent[0]?.headers.Authorization).toBe("Bearer ht_kurz");
  });

  it("nennt bei einer Absage Länge und Prüfsumme, aber nie den Schlüssel", () => {
    const { notes } = run(build(), {
      now, samples: all, key: KEY,
      respond: () => ({ error: { code: "UNAUTHORIZED", message: "Schlüssel fehlt oder ist ungültig." } }),
    });
    const sum = createHash("sha256").update(KEY).digest("hex");
    expect(notes[0]).toContain(`Schlüssel: ${KEY.length} Zeichen, Prüfsumme ${sum}`);
    expect(notes[0]).not.toContain(KEY);
  });

  it("meldet sich, wenn der Empfang ablehnt", () => {
    const refused = run(build(), {
      now, samples: all, key: "falsch",
      respond: () => ({ error: { code: "UNAUTHORIZED", message: "Schlüssel fehlt oder ist ungültig." } }),
    });
    expect(refused.notes[0]).toContain("Nicht angenommen: Schlüssel fehlt oder ist ungültig.");
    const impossible = run(build(), {
      now, samples: all, key: KEY,
      respond: () => ({ syncRunId: "1", rejected: [{ list: "dailyMetrics", index: 0, code: "OUT_OF_RANGE" }] }),
    });
    expect(impossible.notes[0]).toContain("abgelehnt");
  });

  it("fragt zuerst, was fehlt, mit Schlüssel und Zeitzone", () => {
    const { asked } = run(build(), { now, samples: all, key: KEY });
    expect(asked).toEqual([{ url: `${ADDRESS}/next?version=5&timeZone=Europe/Berlin`, headers: { Authorization: `Bearer ${KEY}` }, body: "" }]);
  });

  it("schickt bei der letzten Nacht nur den Schlaf von heute", () => {
    const { sent, stopped } = run(build(), { now, samples: all, key: KEY, next: { daysAgo: 0 } });
    expect(stopped).toBe("");
    expect(metrics(sent)).toEqual([{ day: "2026-01-16", metric: "sleep_minutes", value: 420 }]);
  });

  it.each([1, 2, 3, 4, 5, 6, 7])("holt den Tag vor %i Tagen nach", (ago) => {
    const day = 16 - ago;
    const name = `2026-01-${String(day).padStart(2, "0")}`;
    const samples = [
      sample("Steps", at(day, 12), 1000), sample("Steps", at(day - 1, 12), 5), sample("Steps", at(day + 1, 12), 7),
      sample("Resting Heart Rate", at(day, 0), 50), sample("Heart Rate Variability", at(day, 3), 60),
      sample("Sleep", at(day - 1, 23), "Kern", undefined, at(day, 5)), sample("Sleep", at(day, 23), "Kern", undefined, at(day + 1, 7)),
    ];
    const { sent, stopped } = run(build(), { now, samples: samples.filter(({ start }) => start <= now), key: KEY, next: { daysAgo: ago } });
    expect(stopped).toBe("");
    expect(metrics(sent)).toEqual([
      { day: name, metric: "steps", value: 1000 }, { day: name, metric: "resting_hr", value: 50 },
      { day: name, metric: "hrv_sdnn", value: 60 }, { day: name, metric: "sleep_minutes", value: 360 },
    ]);
  });

  it("liest und schickt nichts, wenn nichts fehlt", () => {
    expect(run(build(), { now, samples: [], key: KEY, next: { daysAgo: null } })).toMatchObject({ sent: [], notes: [], stopped: "" });
  });

  it("meldet einen falschen Schlüssel schon bei der Frage und schickt dann nichts", () => {
    const next = { error: { code: "UNAUTHORIZED", message: "Schlüssel fehlt oder ist ungültig." } };
    const { sent, notes, stopped } = run(build(), { now, samples: all, key: "falsch", next });
    expect({ sent, stopped, count: notes.length }).toEqual({ sent: [], stopped: "", count: 1 });
    expect(notes[0]).toContain("Nicht angenommen: Schlüssel fehlt oder ist ungültig.");
  });

  it("benutzt nur Aktionen und Bedingungen, die auf dem iPhone schon liefen", () => {
    const actions = build().WFWorkflowActions as { WFWorkflowActionIdentifier: string; WFWorkflowActionParameters: Record<string, unknown> }[];
    const names = new Set(actions.map((action) => action.WFWorkflowActionIdentifier.replace("is.workflow.actions.", "")));
    expect([...names].sort()).toEqual([
      "adjustdate", "appendvariable", "conditional", "count", "date", "downloadurl", "filter.health.quantity", "format.date", "getitemfromlist",
      "gettext", "gettimebetweendates", "getvalueforkey", "hash", "math", "notification", "number", "properties.health.quantity", "repeat.each",
      "round", "setvariable", "statistics", "text.combine", "text.match", "text.replace",
    ]);
    const conditions = actions.map((action) => action.WFWorkflowActionParameters.WFCondition).filter((condition) => condition !== undefined);
    expect(new Set(conditions)).toEqual(new Set([100, 101]));
  });

  it("enthält keinen Schlüssel und fragt beim Hinzufügen danach", () => {
    const workflow = build();
    expect(toPlist(workflow)).not.toMatch(/ht_[\w-]{20}/);
    expect(workflow.WFWorkflowImportQuestions).toMatchObject([{ ActionIndex: 0, ParameterKey: "WFTextActionText" }]);
    expect(workflow.WFWorkflowActions[0]?.WFWorkflowActionIdentifier).toBe("is.workflow.actions.gettext");
  });

  it.each([["62.25", true], ["62,25", true], ["8000", true], ["0", false], ["0.0", false], ["", false], ["2.455 count", false]])(
    "Zahl „%s“ senden: %s", (value, ok) => expect(new RegExp(NUMBER_PATTERN).test(value)).toBe(ok),
  );

  describe("verlangte Messwerte (read)", () => {
    const read = (types: string[], readAs = "rows", readDaysAgo = 1) => ({ daysAgo: null, read: types, readDaysAgo, readAs });
    const parse = ({ body }: Sent) => {
      const parsed = parseSamples(body);
      if ("error" in parsed) throw new Error(parsed.error);
      return parsed.data;
    };

    it.each(["rows", "columns"])("schickt jeden der 166 Werte unverändert: %s", (readAs) => {
      const types = [...QUANTITIES, ...CATEGORIES, "Sleep"];
      expect(new Set(types).size).toBe(166);
      const samples = types.flatMap((type, index) => [
        sample(type, at(15, 9), index + 0.5, 'iPhone "von" Test'), sample(type, at(15, 10), index, "Uhr", at(15, 11)),
      ]);
      const { sent, notes, stopped } = run(build(), { now, samples, key: KEY, next: read(types, readAs) });
      expect({ notes, stopped }).toEqual({ notes: [], stopped: "" });
      expect(sent.every(({ url, headers }) => url === `${ADDRESS}/health` && headers.Authorization === `Bearer ${KEY}`)).toBe(true);
      expect(sent.map(parse)).toEqual(types.map((type, index) => ({
        type, day: "2026-01-15", timeZone: "Europe/Berlin",
        samples: [
          { start: iso(at(15, 9)), end: iso(at(15, 9)), value: String(index + 0.5), unit: "count", source: 'iPhone "von" Test' },
          { start: iso(at(15, 10)), end: iso(at(15, 11)), value: String(index), unit: "count", source: "Uhr" },
        ],
      })));
    });

    it("nimmt bei Zahlen nur den verlangten Tag", () => {
      const samples = [14, 15, 16].map((day) => sample("Heart Rate", at(day, 6), day));
      const values = (ago: number) => run(build(), { now, samples, key: KEY, next: read(["Heart Rate"], "rows", ago) }).sent.map(parse)[0]?.samples.map(({ value }) => value);
      expect([0, 1, 2].map(values)).toEqual([["16"], ["15"], ["14"]]);
    });

    it("meldet einen Tag ohne Messung als leer, ohne Werte des vorigen Messwerts mitzuschicken", () => {
      const samples = [sample("Heart Rate", at(15, 9), 60), { ...sample("Weight", at(10, 9), 80) }];
      const { sent, stopped } = run(build(), { now, samples, key: KEY, next: read(["Heart Rate", "Weight", "Heart Rate"]) });
      expect(stopped).toBe("");
      expect(sent.map(parse).map(({ type, samples: found }) => [type, found.length])).toEqual([["Heart Rate", 1], ["Weight", 0], ["Heart Rate", 1]]);
    });

    it("übergeht einen unbekannten Namen und macht weiter", () => {
      const { sent, stopped } = run(build(), { now, samples: all, key: KEY, next: read(["Gibt es nicht", "Steps"]) });
      expect(stopped).toBe("");
      expect(sent.map(parse).map(({ samples: found }) => found.length)).toEqual([0, 4]); // mit der Messung um genau Mitternacht
    });

    it("hat alles davor gesendet, wenn iOS bei einem nie gemessenen Wert abbricht", () => {
      const { sent, stopped } = run(build(), { now, samples: all, key: KEY, next: read(["Steps", "Vitamin C", "Heart Rate"]) });
      expect(sent.map(parse).map(({ type }) => type)).toEqual(["Steps"]);
      expect(stopped).toBe("Keine Daten: Vitamin C");
    });

    it("schickt Tageswerte und danach die Schlafphasen, die Dauer nicht mehr einzeln", () => {
      const { sent, stopped } = run(build(), { now, samples: all, key: KEY, next: { ...read(["Sleep"]), daysAgo: 1 } });
      expect(stopped).toBe("");
      expect(metrics(sent.slice(0, 1)).map((m) => m.metric)).toEqual(["steps", "resting_hr", "hrv_sdnn"]);
      expect(sent).toHaveLength(2);
      const segments = sleepOf(parse(sent[1]!));
      expect(segments.map(({ phase }) => phase)).toEqual(["core", "awake", "deep"]);
    });

    it("meldet eine Absage", () => {
      const respond = () => ({ error: { code: "VALIDATION_ERROR", message: "Falsche Form." } });
      expect(run(build(), { now, samples: all, key: KEY, next: read(["Steps"]), respond }).notes[0]).toContain("Falsche Form.");
    });
  });
});
