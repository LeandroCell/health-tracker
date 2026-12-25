-- Aufgabe 2.7: Gewicht, Umfänge und Fotos.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Gewicht“ nicht laden.
-- Jede Person sieht, ändert und löscht nur eigene Zeilen. Fotos kommen schon verschlüsselt hier an.

create table public.weight_profile (
  person_id uuid primary key default public.current_person(),
  height double precision not null check (height between 120 and 230),
  age smallint not null check (age between 14 and 100),
  goal double precision not null check (goal between 30 and 250),
  -- Das Ziel folgt aus der Größe, solange die Person keines festlegt.
  goal_is_normal boolean not null default true
);

create table public.weight_entries (
  person_id uuid not null default public.current_person(),
  day date not null check (day >= '2000-01-01'),
  weight double precision not null check (weight between 30 and 350),
  note text not null default '' check (char_length(note) <= 2000),
  -- Fotos je Ansicht als Kennung aus weight_photos, dazu Umfänge in cm, ihre Herkunft, Messlinien und Einschätzung.
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and char_length(details::text) <= 20000),
  primary key (person_id, day)
);

create table public.weight_photos (
  id uuid primary key,
  person_id uuid not null default public.current_person(),
  created_at timestamptz not null default now(),
  -- Verschlüsselt auf dem Server, als Base64. Ohne den Schlüssel bei Vercel ist das Foto nicht lesbar.
  content text not null check (char_length(content) between 1 and 3000000)
);
create index weight_photos_person on public.weight_photos (person_id);

alter table public.weight_profile enable row level security;
alter table public.weight_entries enable row level security;
alter table public.weight_photos enable row level security;

revoke all on public.weight_profile, public.weight_entries, public.weight_photos from public, anon, authenticated, service_role;
-- Der Server braucht die Tabellen nur für die Sicherung.
grant select, insert on public.weight_profile, public.weight_entries, public.weight_photos to service_role;
-- Die Person fehlt in den Listen: Sie lässt sich weder mitschicken noch ändern.
grant select, delete, insert (height, age, goal, goal_is_normal), update (height, age, goal, goal_is_normal) on public.weight_profile to authenticated;
grant select, delete, insert (day, weight, note, details), update (day, weight, note, details) on public.weight_entries to authenticated;
grant select, delete, insert (id, content) on public.weight_photos to authenticated;

create policy "eigene Zeilen lesen" on public.weight_profile for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.weight_profile for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.weight_profile for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.weight_profile for delete to authenticated using (person_id = (select public.current_person()));

create policy "eigene Zeilen lesen" on public.weight_entries for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.weight_entries for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.weight_entries for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.weight_entries for delete to authenticated using (person_id = (select public.current_person()));

create policy "eigene Zeilen lesen" on public.weight_photos for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.weight_photos for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.weight_photos for delete to authenticated using (person_id = (select public.current_person()));

-- Beide wie in 20261227000000, ergänzt um die neuen Tabellen.
create or replace function public.export_my_data() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'daily_metrics', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.day, t.metric, t.source), '[]') from public.daily_metrics t),
    'sleep_segments', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.start_at, t.phase), '[]') from public.sleep_segments t),
    'entries', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.occurred_at, t.id), '[]') from public.entries t),
    'entry_fields', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.entry_fields t),
    'weight_profile', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id'), '[]') from public.weight_profile t),
    'weight_entries', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.day), '[]') from public.weight_entries t),
    'weight_photos', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.weight_photos t),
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
  delete from public.weight_profile where person_id = public.current_person();
  delete from public.weight_entries where person_id = public.current_person();
  delete from public.weight_photos where person_id = public.current_person();
end;
$$;
