-- Aufgabe 3.2: Gewohnheiten und Ziele.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Gewohnheiten“ nicht laden.
-- Jede Person sieht, ändert und löscht nur eigene Zeilen.

-- Die Kennung kommt aus der App. So legt ein zweites Senden nichts doppelt an.
create table public.habits (
  id uuid primary key,
  person_id uuid not null default public.current_person(),
  name text not null check (char_length(name) between 1 and 40),
  -- Name eines Symbols aus ui/symbole.tsx. Kennt die App es nicht, zeigt sie einen Haken.
  symbol text not null default 'check' check (symbol ~ '^[a-z]{1,20}$'),
  -- An so vielen Tagen pro Woche. 7 heißt täglich.
  weekly_goal smallint not null check (weekly_goal between 1 and 7),
  created_at timestamptz not null default now(),
  -- Beendete Gewohnheiten behalten ihre Haken.
  archived_at timestamptz,
  -- Nur dafür da, dass habit_checks Person und Gewohnheit zusammen prüfen kann.
  unique (person_id, id)
);

-- Ein Haken ist eine Zeile, kein Haken ist keine Zeile. Der Hauptschlüssel verhindert zwei Haken am selben Tag.
-- Der Tag steht hier selbst: Man hakt einen Tag ab, keinen Zeitpunkt, und das auch nachträglich.
create table public.habit_checks (
  person_id uuid not null default public.current_person(),
  habit_id uuid not null,
  day date not null check (day >= '2000-01-01'),
  primary key (person_id, habit_id, day),
  -- Mit der Person im Verweis kann niemand etwas an eine fremde Gewohnheit hängen.
  -- Bekommt eine Person nach einem Verlust eine neue Kennung (docs/sicherung.md), ziehen die Haken mit um.
  foreign key (person_id, habit_id) references public.habits (person_id, id) on update cascade on delete cascade
);

alter table public.habits enable row level security;
alter table public.habit_checks enable row level security;

revoke all on public.habits, public.habit_checks from public, anon, authenticated, service_role;
-- Der Server braucht beide Tabellen nur für die Sicherung.
grant select, insert on public.habits, public.habit_checks to service_role;
-- Die Person fehlt in den Listen: Sie lässt sich weder mitschicken noch ändern.
grant select, delete, insert (id, name, symbol, weekly_goal), update (name, symbol, weekly_goal, archived_at) on public.habits to authenticated;
grant select, delete, insert (habit_id, day) on public.habit_checks to authenticated;

create policy "eigene Zeilen lesen" on public.habits for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.habits for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.habits for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.habits for delete to authenticated using (person_id = (select public.current_person()));

create policy "eigene Zeilen lesen" on public.habit_checks for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.habit_checks for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.habit_checks for delete to authenticated using (person_id = (select public.current_person()));

-- Alle Gewohnheiten mit ihren Tagen in einer Abfrage: Die Data API würde die Haken nach 1000 Zeilen abschneiden.
-- Welche Zeilen das sind, entscheiden die Zugriffsregeln.
create function public.my_habits() returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(h) - 'person_id' || jsonb_build_object(
    'days', (select coalesce(jsonb_agg(c.day order by c.day), '[]') from public.habit_checks c where c.person_id = h.person_id and c.habit_id = h.id)
  ) order by h.created_at, h.id), '[]') from public.habits h;
$$;
revoke execute on function public.my_habits() from public, anon, service_role;
grant execute on function public.my_habits() to authenticated;

-- Beide wie in 20270101000000, ergänzt um die neuen Tabellen.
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
    'habits', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.habits t),
    'habit_checks', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.habit_id, t.day), '[]') from public.habit_checks t),
    'sync_runs', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.received_at, t.id), '[]') from public.sync_runs t),
    'ingest_keys', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.key_hash), '[]') from public.ingest_keys t),
    'read_keys', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.key_hash), '[]') from public.read_keys t),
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
  delete from public.sync_runs where person_id = public.current_person();
  delete from public.entries where person_id = public.current_person();
  delete from public.entry_fields where person_id = public.current_person();
  delete from public.weight_profile where person_id = public.current_person();
  delete from public.weight_entries where person_id = public.current_person();
  delete from public.weight_photos where person_id = public.current_person();
  delete from public.habit_checks where person_id = public.current_person();
  delete from public.habits where person_id = public.current_person();
  delete from public.settings where person_id = public.current_person();
end;
$$;
