// Baut erfundene Exporte aus Apple Health, so aufgebaut wie die echten.
import { deflateRawSync } from "node:zlib";

const device = {
  watch: ' device="&lt;&lt;HKDevice: 0x1&gt;, name:Apple Watch, manufacturer:Apple Inc., model:Watch, hardware:Watch6,14&gt;"',
  phone: ' device="&lt;&lt;HKDevice: 0x2&gt;, name:iPhone, manufacturer:Apple Inc., model:iPhone, hardware:iPhone18,1&gt;"',
  none: "",
};
export type Origin = { name: string; device: keyof typeof device };
export const watch: Origin = { name: "Apple\u00a0Watch von Test", device: "watch" };
export const phone: Origin = { name: "iPhone von Test", device: "phone" };

const types = {
  steps: "HKQuantityTypeIdentifierStepCount",
  pulse: "HKQuantityTypeIdentifierRestingHeartRate",
  hrv: "HKQuantityTypeIdentifierHeartRateVariabilitySDNN",
  sleep: "HKCategoryTypeIdentifierSleepAnalysis",
  heart: "HKQuantityTypeIdentifierHeartRate",
};

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

/** Zeiten so wie im Export: „2026-01-15 08:00:00 +0100“. */
export const record = (type: keyof typeof types, start: string, end: string, value: number | string, from: Origin = watch) =>
  ` <Record type="${types[type]}" sourceName="${escape(from.name)}" sourceVersion="12.0"${device[from.device]} unit="count" creationDate="${end}" startDate="${start}" endDate="${end}" value="${type === "sleep" ? `HKCategoryValueSleepAnalysis${value}` : value}"/>`;

export const xml = (records: string[], exported = "2026-01-20 09:00:00 +0100") => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout)*)>
<!ATTLIST Record type CDATA #REQUIRED sourceName CDATA #REQUIRED>
]>
<HealthData locale="de_DE">
 <ExportDate value="${exported}"/>
 <Me HKCharacteristicTypeIdentifierDateOfBirth=""/>
${records.join("\n")}
 <ActivitySummary dateComponents="2026-01-19"/>
</HealthData>
`;

type Options = { /** Ohne Verkleinern abgelegt. */ stored?: boolean; /** Größen im erweiterten Format, wie bei mehr als 4 GB. */ large?: boolean };

/** Eine ZIP-Datei mit den genannten Dateien. */
export function zip(files: Record<string, string | Buffer>, { stored, large }: Options = {}) {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  const push = (part: Buffer) => { parts.push(part); offset += part.length; };
  for (const [path, content] of Object.entries(files)) {
    const name = Buffer.from(path);
    const data = Buffer.from(content);
    const packed = stored ? data : deflateRawSync(data);
    const method = stored ? 0 : 8;
    const at = offset;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    // Größen erst hinter den Daten, so schreibt sie auch das iPhone.
    local.writeUInt16LE(8, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(4, 28);
    push(Buffer.concat([local, name, Buffer.alloc(4), packed]));

    const extra = Buffer.alloc(large ? 28 : 0);
    if (large) {
      extra.writeUInt16LE(1, 0);
      extra.writeUInt16LE(24, 2);
      extra.writeBigUInt64LE(BigInt(data.length), 4);
      extra.writeBigUInt64LE(BigInt(packed.length), 12);
      extra.writeBigUInt64LE(BigInt(at), 20);
    }
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(large ? 0xffffffff : packed.length, 20);
    entry.writeUInt32LE(large ? 0xffffffff : data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt16LE(extra.length, 30);
    entry.writeUInt32LE(large ? 0xffffffff : at, 42);
    directory.push(entry, name, extra);
  }
  const start = offset;
  push(Buffer.concat(directory));
  const size = offset - start;
  const count = Object.keys(files).length;
  if (large) {
    const at = offset;
    const end = Buffer.alloc(56);
    end.writeUInt32LE(0x06064b50, 0);
    end.writeBigUInt64LE(BigInt(count), 32);
    end.writeBigUInt64LE(BigInt(size), 40);
    end.writeBigUInt64LE(BigInt(start), 48);
    push(end);
    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(0x07064b50, 0);
    locator.writeBigUInt64LE(BigInt(at), 8);
    push(locator);
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(large ? 0xffff : count, 10);
  end.writeUInt32LE(large ? 0xffffffff : size, 12);
  end.writeUInt32LE(large ? 0xffffffff : start, 16);
  push(end);
  return Buffer.concat(parts);
}

/** Ein ganzer Export, so wie ihn das iPhone verschickt. */
export const exportZip = (records: string[], exported?: string, options?: Options) => zip({
  "apple_health_export/Export.xml": xml(records, exported),
  "apple_health_export/export_cda.xml": `<ClinicalDocument>${"x".repeat(200_000)}</ClinicalDocument>`,
  "apple_health_export/workout-routes/route_2026-01-15.gpx": "<gpx/>",
}, options);
