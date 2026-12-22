import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const migrations = new URL("../../supabase/migrations/", import.meta.url);

/** Echtes Postgres im Arbeitsspeicher, mit denselben Rollen und Vorgaben wie bei Supabase. */
export async function createDatabase() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(new URL(file, migrations), "utf8"));
  return db;
}

/** Nimmt Aufrufe wie Supabase entgegen (POST /rest/v1/rpc/<Funktion>) und führt sie in der Datenbank aus. */
export function supabaseFetch(db: PGlite, secretKey: string): typeof fetch {
  return async (input, init) => {
    const name = new URL(String(input)).pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)?.[1];
    if (!name || init?.method !== "POST") return new Response(null, { status: 404 });
    if (new Headers(init.headers).get("apikey") !== secretKey) return new Response(null, { status: 401 });
    const args = Object.entries(JSON.parse(String(init.body)) as Record<string, unknown>);
    const list = args.map(([key], index) => `${key} => $${index + 1}`).join(", ");
    return db.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      const { rows } = await tx.query<{ result: unknown }>(`select public.${name}(${list}) as result`, args.map(([, value]) => value));
      return Response.json(rows[0]?.result ?? null);
    });
  };
}
