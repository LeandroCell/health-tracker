import { parseDay, parseEntry, parseProfile } from "../../../../gewicht/messung";
import { deleteEntry, readTracker, respond, saveEntry, saveProfile } from "../../../../gewicht/speicher";

export const GET = (request: Request) => respond(request, readTracker);

export const PUT = (request: Request) => respond(request, async (supabase) => {
  const body = await request.json().catch(() => null);
  await saveEntry(supabase, parseEntry(body?.entry, new Date()), body?.was ? parseDay(body.was) : null);
});

export const PATCH = (request: Request) => respond(request, async (supabase, person) => saveProfile(supabase, person, parseProfile(await request.json().catch(() => null))));

export const DELETE = (request: Request) => respond(request, async (supabase) => deleteEntry(supabase, parseDay(new URL(request.url).searchParams.get("tag"))));
