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
    create schema auth;
    grant usage on schema auth to anon, authenticated, service_role;
    create function auth.jwt() returns jsonb language sql stable
      return nullif(current_setting('request.jwt.claims', true), '')::jsonb;
    create function auth.uid() returns uuid language sql stable
      return (auth.jwt() ->> 'sub')::uuid;
  `);
  for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(new URL(file, migrations), "utf8"));
  return db;
}

/** Führt eine Abfrage so aus, wie Supabase es mit den Angaben aus einem Anmeldetoken tut. */
export function queryAs(db: PGlite, role: "anon" | "authenticated", claims: object | null, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [claims ? JSON.stringify(claims) : ""]);
    await tx.exec(`set local role ${role}`);
    return tx.query(sql, params);
  });
}

/** Nimmt Aufrufe wie Supabase entgegen (POST /rest/v1/rpc/<Funktion>) und führt sie in der Datenbank aus. */
export function supabaseFetch(db: PGlite, secretKey: string): typeof fetch {
  return async (input, init) => {
    const name = new URL(String(input)).pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)?.[1];
    if (!name || init?.method !== "POST") return new Response(null, { status: 404 });
    const headers = new Headers(init.headers);
    // Die neuen Schlüssel (sb_secret_…) gehören laut Supabase nur in „apikey“.
    if (headers.get("apikey") !== secretKey || headers.has("authorization")) return new Response(null, { status: 401 });
    if (!init.signal) throw new Error("Aufruf ohne Zeitlimit");
    const args = Object.entries(JSON.parse(String(init.body)) as Record<string, unknown>);
    const list = args.map(([key], index) => `${key} => $${index + 1}`).join(", ");
    const run = db.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      const { rows } = await tx.query<{ result: unknown }>(`select public.${name}(${list}) as result`, args.map(([, value]) => value));
      return Response.json(rows[0]?.result ?? null);
    });
    // Lehnt die Datenbank ab, antwortet Supabase mit einem Fehlerstatus und dem Text der Datenbank.
    return run.catch((error: Error) => Response.json({ message: error.message }, { status: 400 }));
  };
}
