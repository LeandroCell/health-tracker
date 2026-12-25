import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseIngest, splitMetrics } from "../empfang/pruefen";
import { toPlist } from "./bausteine.mjs";
import { build as buildRead } from "./health-lesen.mjs";
import { ADDRESS, build, NUMBER_PATTERN } from "./health-senden.mjs";
import { run, type Sample, type Sent } from "./nachbau";

// Alle Werte sind erfunden.
const now = new Date(2026, 0, 16, 7, 30);
const at = (day: number, hour: number, minute = 0) => new Date(2026, 0, day, hour, minute);
const sample = (type: string, start: Date, value: string | number, source = "Apple Watch von Test", end = start): Sample =>
  ({ type, start, end, value, source });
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
    expect(asked).toEqual([{ url: `${ADDRESS}/next?timeZone=Europe/Berlin`, headers: { Authorization: `Bearer ${KEY}` }, body: "" }]);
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

  it("enthält keinen Schlüssel und fragt beim Hinzufügen danach", () => {
    const workflow = build();
    expect(toPlist(workflow)).not.toMatch(/ht_[\w-]{20}/);
    expect(workflow.WFWorkflowImportQuestions).toMatchObject([{ ActionIndex: 0, ParameterKey: "WFTextActionText" }]);
    expect(workflow.WFWorkflowActions[0]?.WFWorkflowActionIdentifier).toBe("is.workflow.actions.gettext");
  });

  it.each([["62.25", true], ["62,25", true], ["8000", true], ["0", false], ["0.0", false], ["", false], ["2.455 count", false]])(
    "Zahl „%s“ senden: %s", (value, ok) => expect(new RegExp(NUMBER_PATTERN).test(value)).toBe(ok),
  );
});
