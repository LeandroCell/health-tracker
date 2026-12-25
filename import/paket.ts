import type { SleepSegment } from "../empfang/pruefen";
import type { Found, ImportValue } from "./rechnen";

/** Werte je Anfrage. Die Firewall erlaubt 30 Anfragen in 10 Minuten, zehn Jahre brauchen so etwa acht. */
export const PACKET = 2_000;
/** Phasen je Anfrage. Der Vertrag erlaubt 5.000, eine Nacht hat 30 bis 60. */
export const NIGHT_PACKET = 4_500;

export type Packet = { values: ImportValue[] } | { segments: SleepSegment[] };
export const sizeOf = (packet: Packet) => ("values" in packet ? packet.values : packet.segments).length;

/** Erst die Tageswerte, dann die Phasen. Eine Nacht steht immer ganz in einem Paket, sonst bliebe nach einem Abbruch eine halbe zurück. */
export function packetsOf({ values, nights }: Pick<Found, "values" | "nights">): Packet[] {
  const packets: Packet[] = [];
  for (let start = 0; start < values.length; start += PACKET) packets.push({ values: values.slice(start, start + PACKET) });
  let segments: SleepSegment[] = [];
  for (const night of nights) {
    if (segments.length && segments.length + night.segments.length > NIGHT_PACKET) {
      packets.push({ segments });
      segments = [];
    }
    segments = [...segments, ...night.segments];
  }
  if (segments.length) packets.push({ segments });
  return packets;
}
