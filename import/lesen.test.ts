import { describe, expect, it } from "vitest";
import { exportZip, record, watch, xml, zip } from "../tests/support/export";
import { readExport } from "./lesen";

const file = (data: Buffer | string) => new Blob([typeof data === "string" ? data : new Uint8Array(data)]);
const pulse = record("pulse", "2026-01-15 00:00:00 +0100", "2026-01-15 23:00:00 +0100", 52);
const values = async (data: Buffer | string) => (await readExport(file(data))).values;
const expected = [{ day: "2026-01-15", metric: "resting_hr", value: 52 }];

describe("Export lesen", () => {
  it("findet die Werte in der ZIP-Datei des iPhones", async () => {
    expect(await values(exportZip([pulse]))).toEqual(expected);
  });

  it("liest auch unverkleinerte, sehr große und schon entpackte Dateien", async () => {
    expect(await values(exportZip([pulse], undefined, { stored: true }))).toEqual(expected);
    expect(await values(exportZip([pulse], undefined, { large: true }))).toEqual(expected);
    expect(await values(xml([pulse]))).toEqual(expected);
  });

  it("findet den Export auch unter einem anderen Namen", async () => {
    expect(await values(zip({ "apple_health_export/Exportación.xml": xml([pulse]), "apple_health_export/export_cda.xml": "<a/>" }))).toEqual(expected);
  });

  it("stimmt bei jeder Stückelung und meldet den Fortschritt", async () => {
    const records = Array.from({ length: 28 }, (_, index) => record("steps", `2026-01-${String(index + 1).padStart(2, "0")} 12:00:00 +0100`, `2026-01-${String(index + 1).padStart(2, "0")} 12:05:00 +0100`, 100 + index, { ...watch, name: "Uhr „ä“ 🏃" }));
    const bytes = new TextEncoder().encode(xml(records, "2026-02-20 09:00:00 +0100"));
    const whole = (await readExport(new Blob([bytes]))).values;
    expect(whole).toHaveLength(28);
    for (const size of [7, 64, 333, 5000]) {
      const blob = new Blob([bytes]);
      const steps: number[] = [];
      blob.stream = () => new ReadableStream({
        start(controller) {
          for (let at = 0; at < bytes.length; at += size) controller.enqueue(bytes.slice(at, at + size));
          controller.close();
        },
      });
      expect((await readExport(blob, (share) => steps.push(share))).values).toEqual(whole);
      expect(steps.at(-1)).toBe(1);
      expect(steps).toEqual([...steps].sort((a, b) => a - b));
    }
  });

  it("sagt verständlich, was mit der Datei nicht stimmt", async () => {
    const good = exportZip([pulse]);
    const broken = Buffer.from(good);
    broken.fill(0xff, 90, 200);
    const cases: [Buffer | string, RegExp][] = [
      ["", /leer/],
      ["Einkaufsliste", /kein Export aus Apple Health/],
      [zip({ "urlaub.jpg": "Bild" }), /kein Export aus Apple Health/],
      [zip({ "seite.xml": "<html></html>" }), /kein Export aus Apple Health/],
      [good.subarray(0, good.length - 400), /unvollständig/],
      [broken, /beschädigt/],
      [xml([pulse]).slice(0, -40), /unvollständig/],
      [xml([record("heart", "2026-01-15 08:00:00 +0100", "2026-01-15 08:00:00 +0100", 70)]), /keine Werte/],
    ];
    for (const [data, message] of cases) await expect(readExport(file(data)), String(message)).rejects.toThrow(message);
  });
});
