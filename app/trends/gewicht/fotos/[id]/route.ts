import { Refused } from "../../../../../gewicht/messung";
import { MAX_BYTES } from "../../../../../gewicht/schloss";
import { readPhoto, respond, savePhoto } from "../../../../../gewicht/speicher";
import { isId } from "../../../../../tagebuch/eintrag";

type Context = { params: Promise<{ id: string }> };

async function photoId({ params }: Context) {
  const { id } = await params;
  if (!isId(id)) throw new Refused("Dieses Foto gibt es nicht.", 404);
  return id;
}

export const GET = (request: Request, context: Context) => respond(request, async (supabase) => readPhoto(supabase, await photoId(context)));

export const PUT = (request: Request, context: Context) => respond(request, async (supabase) => {
  const id = await photoId(context);
  const photo = new Uint8Array(await request.arrayBuffer());
  if (photo.length > MAX_BYTES) throw new Refused("Das Foto ist zu groß.", 413);
  // Jedes JPEG beginnt so. Die Seite wandelt vorher alles in JPEG um.
  if (photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) throw new Refused("Das ist kein lesbares Foto.");
  await savePhoto(supabase, id, photo);
});
