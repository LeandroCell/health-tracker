import "server-only";
import { isDeepStrictEqual } from "node:util";
import { explain } from "../konto/fehler";
import { getAuthClient, requirePerson } from "../konto/sitzung";
import { answerInTime } from "../konto/supabase";
import { type Entry, type Profile, Refused, type Row, toEntry } from "./messung";
import { lock, unlock } from "./schloss";

const DUPLICATE = "23505";
/** So meldet Supabase eine Tabelle, die es noch nicht gibt. */
const MISSING_TABLE = ["PGRST205", "42P01"];
const PAGE = 1000;
const DAY = 864e5;
const HEADERS = { "cache-control": "private, no-store" };

const EXISTS = "Für dieses Datum gibt es schon eine Messung. Bearbeite sie im Protokoll.";
const GONE = "Diese Messung gibt es nicht mehr. Lade die Seite neu.";
const OTHER = "Hier ist inzwischen ein anderes Konto angemeldet. Lade die Seite neu.";

type Client = Awaited<ReturnType<typeof getAuthClient>>;
type Reply<T> = { data: T | null; error: { code?: string } | null };

/** Beantwortet eine Anfrage der Seite. Welche Zeilen dabei erreichbar sind, entscheidet die Datenbank anhand der Anmeldung. */
export async function respond(request: Request, work: (supabase: Client, person: string) => Promise<unknown>) {
  try {
    const { id } = await requirePerson();
    // Die Seite nennt das Konto, für das sie geladen wurde. Sonst landete eine Messung nach einem Kontowechsel beim anderen.
    if (request.method !== "GET" && request.headers.get("x-person") !== id) throw new Refused(OTHER, 409);
    const result = await work(await getAuthClient(), id);
    return result instanceof Response ? result : Response.json(result ?? { done: true }, { headers: HEADERS });
  } catch (error) {
    if (error instanceof Refused) return Response.json({ error: error.message }, { status: error.status, headers: HEADERS });
    const known = MISSING_TABLE.includes((error as { code?: string }).code ?? "");
    const answer = explain("Gewicht", error);
    return Response.json(known ? { error: "Der Gewichtstracker ist noch nicht eingerichtet. In der Datenbank fehlen seine Tabellen." } : answer, { status: 503, headers: HEADERS });
  }
}

async function run<T>(query: PromiseLike<Reply<T>>) {
  const { data, error } = await answerInTime(Promise.resolve(query));
  if (error) throw error;
  return data as T;
}

/** Supabase liefert höchstens 1000 Zeilen auf einmal. */
async function readAll(supabase: Client) {
  const rows: Row[] = [];
  for (;;) {
    const part = await run<Row[]>(supabase.from("weight_entries").select("day,weight,note,details").order("day").range(rows.length, rows.length + PAGE - 1));
    rows.push(...part);
    if (part.length < PAGE) return rows;
  }
}

export async function readTracker(supabase: Client, person: string): Promise<{ person: string; profile: Profile | null; entries: Entry[] }> {
  const [profiles, rows] = await Promise.all([
    run<{ height: number; age: number; goal: number; goal_is_normal: boolean }[]>(supabase.from("weight_profile").select("height,age,goal,goal_is_normal")),
    readAll(supabase),
  ]);
  const [found] = profiles;
  return { person, profile: found ? { height: found.height, age: found.age, goal: found.goal, auto: found.goal_is_normal } : null, entries: rows.map(toEntry) };
}

export async function saveProfile(supabase: Client, person: string, { height, age, goal, auto }: Profile) {
  const values = { height, age, goal, goal_is_normal: auto };
  const change = () => run<object[]>(supabase.from("weight_profile").update(values).eq("person_id", person).select("height"));
  if ((await change()).length) return;
  const { error } = await answerInTime(Promise.resolve(supabase.from("weight_profile").insert(values)));
  // Kam dieselbe Eingabe gleichzeitig zweimal, gibt es das Profil jetzt.
  if (error?.code === DUPLICATE) await change();
  else if (error) throw error;
}

const readDay = async (supabase: Client, day: string) => (await run<Row[]>(supabase.from("weight_entries").select("day,weight,note,details").eq("day", day)))[0];

/** `was` ist der bisherige Tag beim Bearbeiten. Doppeltes Senden ändert nichts und meldet keinen Fehler. */
export async function saveEntry(supabase: Client, row: Row, was: string | null) {
  const before = was ? await readDay(supabase, was) : undefined;
  const { data, error } = was
    ? await answerInTime(Promise.resolve(supabase.from("weight_entries").update(row).eq("day", was).select("day")))
    : await answerInTime(Promise.resolve(supabase.from("weight_entries").insert(row)));
  if (error && error.code !== DUPLICATE) throw error;
  if (error || (was && !data?.length)) {
    if (!isDeepStrictEqual(await readDay(supabase, row.day), row)) throw new Refused(error ? EXISTS : GONE, 409);
  }
  await dropPhotos(supabase, before);
}

export async function deleteEntry(supabase: Client, day: string) {
  const before = await readDay(supabase, day);
  await run(supabase.from("weight_entries").delete().eq("day", day).select("day"));
  await dropPhotos(supabase, before);
}

/** Löscht Fotos, die zu keiner Messung mehr gehören: ersetzte sofort, liegen gebliebene nach einem Tag. */
async function dropPhotos(supabase: Client, before?: Row) {
  try {
    const used = new Set((await readAll(supabase)).flatMap(({ details }) => Object.values(details.photos ?? {})));
    const replaced = Object.values(before?.details.photos ?? {});
    const photos = await run<{ id: string; created_at: string }[]>(supabase.from("weight_photos").select("id,created_at"));
    const gone = photos.filter(({ id, created_at }) => !used.has(id) && (replaced.includes(id) || Date.now() - Date.parse(created_at) > DAY)).map(({ id }) => id);
    if (gone.length) await run(supabase.from("weight_photos").delete().in("id", gone).select("id"));
  } catch (error) {
    // Die Messung ist schon gespeichert. Beim nächsten Speichern wird wieder aufgeräumt.
    explain("Fotos aufräumen", error);
  }
}

export async function savePhoto(supabase: Client, id: string, photo: Uint8Array) {
  const { error } = await answerInTime(Promise.resolve(supabase.from("weight_photos").insert({ id, content: lock(photo, id) })));
  if (error && error.code !== DUPLICATE) throw error;
}

export async function readPhoto(supabase: Client, id: string) {
  const [found] = await run<{ content: string }[]>(supabase.from("weight_photos").select("content").eq("id", id));
  if (!found) throw new Refused("Dieses Foto gibt es nicht.", 404);
  return new Response(new Uint8Array(unlock(found.content, id)), { headers: { ...HEADERS, "content-type": "image/jpeg" } });
}
