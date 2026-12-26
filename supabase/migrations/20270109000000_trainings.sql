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

-- Beide wie in 20270107000000, ergänzt um die neue Tabelle.
create or replace function public.export_my_data() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'daily_metrics', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.day, t.metric, t.source), '[]') from public.daily_metrics t),
    'sleep_segments', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.start_at, t.phase), '[]') from public.sleep_segments t),
    'health_values', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.metric, t.day, t.source, t.hour), '[]') from public.health_values t),
    'health_requests', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.metric, t.day), '[]') from public.health_requests t),
    'entries', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.occurred_at, t.id), '[]') from public.entries t),
    'entry_fields', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.entry_fields t),
    'weight_profile', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id'), '[]') from public.weight_profile t),
    'weight_entries', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.day), '[]') from public.weight_entries t),
    'weight_photos', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.weight_photos t),
    'habits', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.habits t),
    'habit_checks', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.habit_id, t.day), '[]') from public.habit_checks t),
    'foods', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.foods t),
    'food_log', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.occurred_at, t.id), '[]') from public.food_log t),
    'workouts', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.started_at, t.id), '[]') from public.workouts t),
    'nutrition_goals', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id'), '[]') from public.nutrition_goals t),
    'sync_runs', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.received_at, t.id), '[]') from public.sync_runs t),
    'ingest_keys', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.key_hash), '[]') from public.ingest_keys t),
    'read_keys', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.key_hash), '[]') from public.read_keys t),
    'reminders', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id'), '[]') from public.reminders t),
    'push_devices', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.push_devices t),
    'settings', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id'), '[]') from public.settings t)
  );
$$;

create or replace function public.delete_my_data() returns void
language plpgsql set search_path = '' as $$
begin
  -- Löschen und Übertragung warten aufeinander, siehe 20261226000000.
  lock table public.ingest_keys in access exclusive mode;
  -- Vor den Werten: Ein laufender Abruf wird erst fertig, ein späterer findet keinen Schlüssel mehr.
  delete from public.read_keys where person_id = public.current_person();
  delete from public.ingest_keys where person_id = public.current_person();
  delete from public.daily_metrics where person_id = public.current_person();
  delete from public.sleep_segments where person_id = public.current_person();
  delete from public.health_values where person_id = public.current_person();
  delete from public.health_requests where person_id = public.current_person();
  delete from public.sync_runs where person_id = public.current_person();
  delete from public.entries where person_id = public.current_person();
  delete from public.entry_fields where person_id = public.current_person();
  delete from public.weight_profile where person_id = public.current_person();
  delete from public.weight_entries where person_id = public.current_person();
  delete from public.weight_photos where person_id = public.current_person();
  delete from public.habit_checks where person_id = public.current_person();
  delete from public.habits where person_id = public.current_person();
  delete from public.foods where person_id = public.current_person();
  delete from public.food_log where person_id = public.current_person();
  delete from public.workouts where person_id = public.current_person();
  delete from public.nutrition_goals where person_id = public.current_person();
  delete from public.reminders where person_id = public.current_person();
  delete from public.push_devices where person_id = public.current_person();
  delete from public.settings where person_id = public.current_person();
end;
$$;
