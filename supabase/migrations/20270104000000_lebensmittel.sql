-- Aufgabe 5.1: Selbst angelegte Lebensmittel.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Ernährung“ nicht laden.
-- Jede Person sieht, ändert und löscht nur eigene Zeilen. Daten von Open Food Facts stehen hier nicht, sie haben eine eigene Lizenz.

-- Die Kennung kommt aus der App. So legt ein zweites Senden nichts doppelt an.
create table public.foods (
  id uuid primary key,
  person_id uuid not null default public.current_person(),
  -- Nummer unter dem Barcode. Fehlt bei Unverpacktem.
  code text check (code ~ '^([0-9]{8}|[0-9]{13,14})$'),
  name text not null check (char_length(name) between 1 and 100),
  brand text check (char_length(brand) between 1 and 100),
  -- Alle Werte gelten je 100 g oder je 100 ml. Gramm, außer kcal. Leer heißt unbekannt, nie 0.
  unit text not null default 'g' check (unit in ('g', 'ml')),
  kcal numeric(5, 1) check (kcal between 0 and 900),
  fat numeric(5, 2) check (fat between 0 and 100),
  saturated_fat numeric(5, 2) check (saturated_fat between 0 and 100),
  carbohydrates numeric(5, 2) check (carbohydrates between 0 and 100),
  sugars numeric(5, 2) check (sugars between 0 and 100),
  fiber numeric(5, 2) check (fiber between 0 and 100),
  protein numeric(5, 2) check (protein between 0 and 100),
  salt numeric(5, 2) check (salt between 0 and 100),
  created_at timestamptz not null default now(),
  -- Ein Teil ist nie größer als das Ganze.
  check (saturated_fat <= fat),
  check (sugars <= carbohydrates),
  -- Beim Scannen soll es zu einer Nummer nur ein eigenes Produkt geben. Ohne Nummer gibt es beliebig viele.
  unique (person_id, code)
);

alter table public.foods enable row level security;

revoke all on public.foods from public, anon, authenticated, service_role;
-- Der Server braucht die Tabelle nur für die Sicherung.
grant select, insert on public.foods to service_role;
-- Die Person fehlt in den Listen: Sie lässt sich weder mitschicken noch ändern.
grant select, delete,
  insert (id, code, name, brand, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt),
  update (code, name, brand, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt)
  on public.foods to authenticated;

create policy "eigene Zeilen lesen" on public.foods for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.foods for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.foods for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.foods for delete to authenticated using (person_id = (select public.current_person()));

-- Beide wie in 20270103000000, ergänzt um die neue Tabelle.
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
    'foods', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.foods t),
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
  delete from public.sync_runs where person_id = public.current_person();
  delete from public.entries where person_id = public.current_person();
  delete from public.entry_fields where person_id = public.current_person();
  delete from public.weight_profile where person_id = public.current_person();
  delete from public.weight_entries where person_id = public.current_person();
  delete from public.weight_photos where person_id = public.current_person();
  delete from public.habit_checks where person_id = public.current_person();
  delete from public.habits where person_id = public.current_person();
  delete from public.foods where person_id = public.current_person();
  delete from public.reminders where person_id = public.current_person();
  delete from public.push_devices where person_id = public.current_person();
  delete from public.settings where person_id = public.current_person();
end;
$$;
