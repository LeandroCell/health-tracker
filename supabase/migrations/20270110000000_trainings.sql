-- Aufgabe 4.2: Gespeicherte Trainings mit Gewicht und Wiederholungen je Satz.
-- Braucht 20270107000000_tagesprotokoll.sql. Vor dem Veröffentlichen der App ausführen, sonst lassen sich Trainings nicht speichern.
-- Jede Person sieht, speichert und löscht nur eigene Trainings.

-- Ein Training kommt am Ende in einem Zug. So entsteht nie ein halbes, und die Kennung aus der App verhindert doppelte.
create table public.workouts (
  id uuid primary key,
  person_id uuid not null default public.current_person(),
  started_at timestamptz not null check (started_at >= '2000-01-01T00:00:00Z'),
  -- Der Vergleich mit einer festen Zeit lehnt Namen ab, die Postgres nicht kennt.
  time_zone text not null check (char_length(time_zone) between 1 and 64 and (timestamptz '2026-01-01T00:00:00Z' at time zone time_zone) is not null),
  seconds integer not null check (seconds between 1 and 43200),
  -- Kopie des Namens, etwa „Oberkörper A“. Ändert sich der Plan später, bleiben alte Trainings, wie sie waren.
  name text not null check (char_length(name) between 1 and 60),
  program text not null check (program ~ '^[a-z]{1,20}$'),
  goal text not null check (goal in ('build', 'lose')),
  -- Geschätzt. Leer heißt unbekannt, nie 0.
  kcal integer check (kcal between 0 and 5000),
  -- Liste aus {exercise, set, reps?, weight?, seconds?, side?}. Die Einzelheiten prüft die App.
  -- „case“ legt die Reihenfolge fest: Die Länge gibt es nur bei Listen.
  sets jsonb not null check (case when jsonb_typeof(sets) = 'array' then jsonb_array_length(sets) between 1 and 100 and char_length(sets::text) <= 20000 else false end),
  created_at timestamptz not null default now()
);
create index workouts_person_time on public.workouts (person_id, started_at desc);

alter table public.workouts enable row level security;

revoke all on public.workouts from public, anon, authenticated, service_role;
-- Der Server braucht die Tabelle nur für die Sicherung.
grant select, insert on public.workouts to service_role;
-- Die Person fehlt in der Liste: Sie lässt sich nicht mitschicken. Ändern darf niemand.
grant select, delete, insert (id, started_at, time_zone, seconds, name, program, goal, kcal, sets) on public.workouts to authenticated;

create policy "eigene Zeilen lesen" on public.workouts for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.workouts for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.workouts for delete to authenticated using (person_id = (select public.current_person()));

-- Herunterladen und Löschen um die Trainings ergänzen, ohne den Rest zu überschreiben:
-- Es kommen gleichzeitig weitere Tabellen dazu, und keine darf dabei wieder herausfallen.
-- Fehlt die Stelle zum Einfügen, bricht die Datei ab. Der Block lässt sich gefahrlos wiederholen,
-- etwa wenn danach eine Datei lief, die beide Funktionen ohne Trainings neu anlegt.
do $do$
declare
  v_old text;
  v_new text;
begin
  v_old := pg_get_functiondef('public.export_my_data()'::regprocedure);
  v_new := replace(v_old, $a$    'nutrition_goals', ($a$, $b$    'workouts', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.started_at, t.id), '[]') from public.workouts t),
    'nutrition_goals', ($b$);
  if v_old not like '%public.workouts%' then
    if v_new = v_old then raise exception 'export_my_data: Stelle für workouts fehlt'; end if;
    execute v_new;
  end if;

  v_old := pg_get_functiondef('public.delete_my_data()'::regprocedure);
  v_new := replace(v_old, $a$  delete from public.nutrition_goals $a$, $b$  delete from public.workouts where person_id = public.current_person();
  delete from public.nutrition_goals $b$);
  if v_old not like '%public.workouts%' then
    if v_new = v_old then raise exception 'delete_my_data: Stelle für workouts fehlt'; end if;
    execute v_new;
  end if;
end;
$do$;
