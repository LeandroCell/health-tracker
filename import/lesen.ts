/** Liest einen Export aus Apple Health Stück für Stück. Läuft nur im Browser, die Datei verlässt das Gerät nicht. */
import { type Found, collect } from "./rechnen";

/** Fehler mit selbst geschriebenem Text für die Seite. */
export class ImportError extends Error {}

const FOREIGN = "Das ist kein Export aus Apple Health.";
const INCOMPLETE = "Die Datei ist unvollständig. Übertrage sie noch einmal vom iPhone.";
const DAMAGED = "Die Datei ist beschädigt. Übertrage sie noch einmal vom iPhone.";

/** Weiter vorne als hier steht der Anfang der Daten in jedem echten Export. */
const EARLY = 1_000_000;

/** `onProgress` bekommt den gelesenen Anteil von 0 bis 1. */
export async function readExport(file: Blob, onProgress: (share: number) => void = () => {}): Promise<Found> {
  if (!file.size) throw new ImportError("Die Datei ist leer.");
  try {
    const zipped = (await view(file, 0, 4)).getUint32(0) === 0x504b0304;
    const found = await readRecords(zipped ? await unzip(file) : { packed: file }, onProgress);
    if (!found.values.length) throw new ImportError("In der Datei stehen keine Werte, die die App kennt.");
    return found;
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError((error as Error).name === "NotReadableError" ? "Der Browser kann die Datei nicht öffnen. Lade sie zuerst ganz auf dieses Gerät." : DAMAGED);
  }
}

type Source = { packed: Blob; unpack?: boolean; size?: number };

async function readRecords({ packed, unpack, size }: Source, onProgress: (share: number) => void) {
  let read = 0;
  const counted = packed.stream().pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(chunk, controller) {
      read += chunk.byteLength;
      onProgress(Math.min(read / packed.size, 1));
      controller.enqueue(chunk);
    },
  }));
  const reader = (unpack ? counted.pipeThrough(new DecompressionStream("deflate-raw")) : counted).getReader();
  const decoder = new TextDecoder();
  // Ein Element mit seinen Angaben. In Anführungszeichen darf auch „>“ stehen.
  const element = /<(\/?HealthData|Record|ExportDate)\b([^">]*(?:"[^"]*"[^">]*)*)>/g;
  const tally = collect();
  let [text, length, started, ended, exported] = ["", 0, false, false, ""];
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      length += part.value.byteLength;
      text += decoder.decode(part.value, { stream: true });
      let end = 0;
      for (const match of text.matchAll(element)) {
        const [all, name, attributes] = match;
        end = match.index + all.length;
        if (name === "Record") tally.add(attributes!);
        else if (name === "ExportDate") exported = attributes!;
        else if (name === "HealthData") started = true;
        else ended = true;
      }
      // Das letzte Element kann mitten im Stück abbrechen, sein Rest kommt mit dem nächsten.
      text = text.slice(Math.max(end, text.lastIndexOf("<")));
      if (!started && length > EARLY) throw new ImportError(FOREIGN);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (!started) throw new ImportError(FOREIGN);
  // Ältere ZIP-Formate merken sich nur die letzten 32 Bit der Größe.
  if (size !== undefined && length % 2 ** 32 !== size % 2 ** 32) throw new ImportError(DAMAGED);
  if (!ended) throw new ImportError(INCOMPLETE);
  onProgress(1);
  return tally.finish(exported);
}

const view = async (file: Blob, start: number, length: number) => new DataView(await file.slice(start, start + length).arrayBuffer());

/** Findet die Messwerte in der ZIP-Datei. Das Verzeichnis dafür steht am Ende der Datei. */
async function unzip(file: Blob): Promise<Source> {
  const tailStart = Math.max(0, file.size - 65_557);
  const tail = await view(file, tailStart, 65_557);
  let at = tail.byteLength - 22;
  while (at >= 0 && tail.getUint32(at) !== 0x504b0506) at--;
  if (at < 0) throw new ImportError(INCOMPLETE);
  let [length, start] = [tail.getUint32(at + 12, true), tail.getUint32(at + 16, true)];
  // Ab 4 GB stehen die Angaben in einem zweiten Verzeichnis, 20 Byte davor steht, wo.
  if (length === 0xffffffff || start === 0xffffffff) {
    const locator = await view(file, tailStart + at - 20, 20);
    const large = await view(file, Number(locator.getBigUint64(8, true)), 56);
    [length, start] = [Number(large.getBigUint64(40, true)), Number(large.getBigUint64(48, true))];
  }

  const directory = await view(file, start, length);
  let best: { size: number; packedSize: number; offset: number; method: number } | undefined;
  for (let entry = 0; entry + 46 <= directory.byteLength && directory.getUint32(entry) === 0x504b0102;) {
    const [nameLength, extraLength, commentLength] = [28, 30, 32].map((offset) => directory.getUint16(entry + offset, true)) as [number, number, number];
    const name = new TextDecoder().decode(new Uint8Array(directory.buffer, entry + 46, nameLength));
    const sizes = [24, 20, 42].map((offset) => directory.getUint32(entry + offset, true));
    const extraEnd = entry + 46 + nameLength + extraLength;
    for (let extra = entry + 46 + nameLength; extra + 4 <= extraEnd; extra += 4 + directory.getUint16(extra + 2, true)) {
      if (directory.getUint16(extra, true) !== 1) continue;
      let field = extra + 4;
      sizes.forEach((value, index) => {
        if (value !== 0xffffffff) return;
        sizes[index] = Number(directory.getBigUint64(field, true));
        field += 8;
      });
    }
    const [size, packedSize, offset] = sizes as [number, number, number];
    // Der Name hängt von der Sprache des iPhones ab. „export_cda.xml“ enthält dieselben Werte in einem anderen Format.
    if (/\.xml$/i.test(name) && !/_cda\.xml$/i.test(name) && size > (best?.size ?? 0)) best = { size, packedSize, offset, method: directory.getUint16(entry + 10, true) };
    entry = extraEnd + commentLength;
  }
  if (!best) throw new ImportError(FOREIGN);
  if (best.method !== 0 && best.method !== 8) throw new ImportError(DAMAGED);
  const local = await view(file, best.offset, 30);
  const from = best.offset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  return { packed: file.slice(from, from + best.packedSize), unpack: best.method === 8, size: best.size };
}
