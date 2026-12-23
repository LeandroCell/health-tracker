-- Aufgabe 3.1: Tagebuch mit eigenen Feldern.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Tagebuch“ nicht anzeigen.

-- Die Kennung kommt aus der App. So trifft ein zweites Senden denselben Eintrag und legt keinen neuen an.
-- Der Tag steht nicht extra da, er ergibt sich aus Zeitpunkt und Zeitzone.
create table public.entries (
  id uuid primary key,
  person_id uuid not null default public.current_person(),
  occurred_at timestamptz not null check (occurred_at >= '2000-01-01T00:00:00Z'),
  time_zone text not null check (char_length(time_zone) between 1 and 64),
  mood smallint check (mood between 1 and 5),
  energy smallint check (energy between 1 and 5),
  stress smallint check (stress between 1 and 5),
  caffeine_mg smallint check (caffeine_mg between 0 and 2000),
  alcohol_drinks double precision check (alcohol_drinks between 0 and 50),
  note text check (char_length(note) between 1 and 2000),
  -- Eigene Felder: Kennung aus entry_fields und Wert, also {"<Kennung>": 3} oder {"<Kennung>": true}.
  custom jsonb not null default '{}' check (jsonb_typeof(custom) = 'object' and char_length(custom::text) <= 5000),
  created_at timestamptz not null default now(),
  check (num_nonnulls(mood, energy, stress, caffeine_mg, alcohol_drinks, note) > 0 or custom <> '{}')
);

create index entries_person_time on public.entries (person_id, occurred_at desc);

-- Entfernte Felder bleiben stehen, damit alte Einträge ihren Namen behalten.
create table public.entry_fields (
  id uuid primary key,
  person_id uuid not null default public.current_person(),
  name text not null check (char_length(name) between 1 and 40),
  type text not null check (type in ('number', 'boolean')),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);

alter table public.entries enable row level security;
alter table public.entry_fields enable row level security;

revoke all on public.entries, public.entry_fields from public, anon, authenticated, service_role;
-- Der Server braucht beide Tabellen nur für die Sicherung.
grant select, insert on public.entries, public.entry_fields to service_role;
-- Die Person fehlt in den Listen: Sie lässt sich weder mitschicken noch ändern.
grant select, delete,
  insert (id, occurred_at, time_zone, mood, energy, stress, caffeine_mg, alcohol_drinks, note, custom),
  update (occurred_at, time_zone, mood, energy, stress, caffeine_mg, alcohol_drinks, note, custom)
  on public.entries to authenticated;
grant select, delete, insert (id, name, type), update (archived_at) on public.entry_fields to authenticated;

create policy "eigene Zeilen lesen" on public.entries for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.entries for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.entries for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.entries for delete to authenticated using (person_id = (select public.current_person()));

create policy "eigene Zeilen lesen" on public.entry_fields for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.entry_fields for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.entry_fields for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.entry_fields for delete to authenticated using (person_id = (select public.current_person()));

-- Beide wie in 20261226000000, ergänzt um die neuen Tabellen. Die Rechte an den Funktionen bleiben beim Ersetzen erhalten.
create or replace function public.export_my_data() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'daily_metrics', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.day, t.metric, t.source), '[]') from public.daily_metrics t),
    'sleep_segments', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.start_at, t.phase), '[]') from public.sleep_segments t),
    'entries', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.occurred_at, t.id), '[]') from public.entries t),
    'entry_fields', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.entry_fields t),
    'sync_runs', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.received_at, t.id), '[]') from public.sync_runs t),
    'ingest_keys', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.key_hash), '[]') from public.ingest_keys t)
  );
$$;

create or replace function public.delete_my_data() returns void
language plpgsql set search_path = '' as $$
begin
  -- Löschen und Übertragung warten aufeinander, siehe 20261226000000.
  lock table public.ingest_keys in access exclusive mode;
  delete from public.ingest_keys where person_id = public.current_person();
  delete from public.daily_metrics where person_id = public.current_person();
  delete from public.sleep_segments where person_id = public.current_person();
  delete from public.sync_runs where person_id = public.current_person();
  delete from public.entries where person_id = public.current_person();
  delete from public.entry_fields where person_id = public.current_person();
end;
$$;
