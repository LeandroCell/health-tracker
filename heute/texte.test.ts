import { expect, test } from "vitest";
import { type Values, judge, shiftDay } from "./rechnen";
import { changeText, dayName, headline, rangeText, unusualTitle, valueText } from "./texte";

const TODAY = "2026-12-26";
const day = (index: number) => shiftDay("2026-12-25", index - 20);
const series = (value: number, latest: number | null) => [...Array.from({ length: 20 }, (_, index) => ({ day: day(index), value })), ...(latest === null ? [] : [{ day: day(20), value: latest }])];
const make = (sleep: number | null, pulse: number | null, hrv: number | null, steps: number | null = 8000, today = TODAY) =>
  judge({ sleep: series(420, sleep), pulse: series(55, pulse), hrv: series(60, hrv), steps: series(8000, steps) }, today)!;

test.each([
  [[420, 55, 60], "Alles im gewohnten Bereich."],
  [[485, 55, 60], "Länger geschlafen."],
  [[485, 51, 60], "Länger geschlafen, ruhigerer Puls."],
  [[335, 60, 52], "Kürzer geschlafen, schnellerer Puls, niedrigere HRV."],
  [[485, 60, 60], "Länger geschlafen, aber schnellerer Puls."],
  // Was die Stufe bestimmt, steht vorn.
  [[485, 60, 52], "Schnellerer Puls, niedrigere HRV, aber länger geschlafen."],
  [[485, 55, null], "Länger geschlafen. HRV fehlt und zählt nicht mit."],
  [[null, null, 60], "Für eine Bewertung fehlen Schlaf und Ruhepuls."],
  [[null, null, null], "Für eine Bewertung fehlen Schlaf, Ruhepuls und HRV."],
] as const)("der Grund zu %j", ([sleep, pulse, hrv], text) => {
  expect(headline(make(sleep, pulse, hrv), TODAY)).toBe(text);
});

test("ein Wert mit zu wenigen Vergleichstagen wird genannt", () => {
  const values: Values = { sleep: series(420, 420), pulse: series(55, 55), hrv: [{ day: "2026-12-25", value: 60 }], steps: [] };
  expect(headline(judge(values, TODAY)!, TODAY)).toBe("Alles im gewohnten Bereich. HRV ist noch zu neu und zählt nicht mit.");
});

test("in den ersten zwei Wochen steht da, wie viele Tage noch fehlen", () => {
  const after = (count: number) => {
    const values = (value: number) => Array.from({ length: count }, (_, index) => ({ day: shiftDay("2026-12-25", -index), value }));
    return headline(judge({ sleep: values(420), pulse: values(55), hrv: [], steps: values(8000) }, TODAY)!, TODAY);
  };
  expect(after(1)).toBe("Noch 13 Tage, dann kennt die App deinen Schnitt.");
  expect(after(13)).toBe("Noch 1 Tag, dann kennt die App deinen Schnitt.");
  expect(after(14)).toBe("Alle 14 Tage sind da. Mit dem nächsten kommt deine erste Erholung.");
});

test("alte Werte nennen ihren Tag", () => {
  expect(headline(make(420, 55, 60, 8000, "2026-12-27"), "2026-12-27")).toBe("Die Werte von gestern sind noch nicht da.");
  expect(headline(make(420, 55, 60, 8000, "2026-12-29"), "2026-12-29")).toBe("Die letzten Werte sind von Freitag.");
  expect(headline(make(420, 55, 60, 8000, "2027-01-20"), "2027-01-20")).toBe("Die letzten Werte sind vom 25. Dezember.");
});

test("der Abstand steht in Worten da", () => {
  const { sleep, pulse, hrv, steps } = make(485, 51, 60, 5090);
  expect(changeText("sleep", sleep)).toBe("1 Std. 5 Min. mehr");
  expect(changeText("pulse", pulse)).toBe("4 weniger");
  expect(changeText("hrv", hrv)).toBe("Wie sonst");
  expect(changeText("steps", steps)).toBe("2.900 weniger");
  expect(changeText("sleep", make(360, 55, 60).sleep)).toBe("1 Std. weniger");
  expect(changeText("sleep", make(null, 55, 60).sleep)).toBeNull();
});

test("Werte in deutscher Schreibweise", () => {
  expect([valueText("sleep", 490), valueText("sleep", 425.6), valueText("sleep", 59.7), valueText("pulse", 54.4), valueText("steps", 8240)]).toEqual(["8:10", "7:06", "1:00", "54", "8.240"]);
});

test("der Hinweis nennt Anzahl und Tag", () => {
  expect(unusualTitle(2, "2026-12-25", TODAY)).toBe("Gestern waren zwei Werte ungewöhnlich");
  expect(unusualTitle(3, TODAY, TODAY)).toBe("Heute sind drei Werte ungewöhnlich");
});

test("der übliche Bereich in Worten", () => {
  const { sleep, pulse } = make(300, 65, 60);
  expect(rangeText("sleep", sleep.usual!)).toBe("Sonst 6:45 bis 7:15");
  expect(rangeText("pulse", pulse.usual!)).toBe("Sonst 54 bis 56");
});

test("der Tag über den Werten", () => {
  expect(["2026-12-26", "2026-12-25", "2026-12-21", "2026-12-19", "2025-12-30"].map((value) => dayName(value, TODAY))).toEqual(["Heute", "Gestern", "Montag", "19. Dezember", "30. Dezember 2025"]);
});
