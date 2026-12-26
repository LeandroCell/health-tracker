const MINUTE = 60_000;

/**
 * Messungen der Uhr, dazu die der anderen Geräte, wenn die Uhr mindestens 60 Sekunden davor und danach nichts gemessen hat.
 * Sonst zählten Schritte doppelt, die Uhr und iPhone gleichzeitig gezählt haben. `list` ist nach Beginn sortiert.
 */
export function withoutOverlap<T extends { start: number; end: number }>(list: T[], isWatch: (sample: T) => boolean): T[] {
  const watch = list.filter(isWatch);
  const phone = list.filter((sample) => !isWatch(sample)).sort((a, b) => a.end - b.end);
  let [next, watchedUntil] = [0, -Infinity];
  const alone = phone.filter(({ start, end }) => {
    while (next < watch.length && watch[next]!.start < end + MINUTE) watchedUntil = Math.max(watchedUntil, watch[next++]!.end);
    return start - watchedUntil >= MINUTE;
  });
  return [...watch, ...alone];
}
