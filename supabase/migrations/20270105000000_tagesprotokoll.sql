-- Aufgabe 5.2: Was jemand isst und trinkt, und die eigenen Tagesziele.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Ernährung“ nicht laden.
-- Jede Person sieht, ändert und löscht nur eigene Zeilen.

-- Name und Nährwerte sind eine Kopie. Ändert oder löscht jemand das Produkt später, bleiben alte Tage, wie sie waren.
create table public.food_log (
  id uuid primary key,
  person_id uuid not null default public.current_person(),
  occurred_at timestamptz not null check (occurred_at >= '2000-01-01T00:00:00Z'),
  -- Eine unbekannte Zeitzone würde später die ganze Seite stören. Hier scheitert sie schon beim Speichern.
  time_zone text not null check (char_length(time_zone) between 1 and 64 and (timestamptz '2026-01-01T00:00:00Z' at time zone time_zone) is not null),
  name text not null check (char_length(name) between 1 and 100),
  -- Menge in `unit`. Die Nährwerte gelten je 100 davon. Gramm, außer kcal. Leer heißt unbekannt, nie 0.
  amount numeric(5, 1) not null check (amount > 0 and amount <= 5000),
  unit text not null default 'g' check (unit in ('g', 'ml')),
  water boolean not null default false,
  kcal numeric(5, 1) check (kcal between 0 and 900),
  fat numeric(5, 2) check (fat between 0 and 100),
  saturated_fat numeric(5, 2) check (saturated_fat between 0 and 100),
  carbohydrates numeric(5, 2) check (carbohydrates between 0 and 100),
  sugars numeric(5, 2) check (sugars between 0 and 100),
  fiber numeric(5, 2) check (fiber between 0 and 100),
  protein numeric(5, 2) check (protein between 0 and 100),
  salt numeric(5, 2) check (salt between 0 and 100),
  created_at timestamptz not null default now(),
  check (saturated_fat <= fat),
  check (sugars <= carbohydrates),
  -- Wasser hat keine Nährwerte. Es zählt nur zur Trinkmenge.
  check (not water or (unit = 'ml' and num_nonnulls(kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt) = 0))
);

create index food_log_person_time on public.food_log (person_id, occurred_at desc);

-- Höchstens eine Zeile je Person. Leer heißt kein Ziel. Die Grenzen fangen Tippfehler ab und sind keine Empfehlungen.
create table public.nutrition_goals (
  person_id uuid primary key default public.current_person(),
  kcal integer check (kcal between 1 and 20000),
  protein integer check (protein between 1 and 2000),
  fat integer check (fat between 1 and 2000),
  carbohydrates integer check (carbohydrates between 1 and 2000),
  -- in ml
  water integer check (water between 1 and 20000)
);

alter table public.food_log enable row level security;
alter table public.nutrition_goals enable row level security;

revoke all on public.food_log, public.nutrition_goals from public, anon, authenticated, service_role;
-- Der Server braucht die Tabellen nur für die Sicherung.
grant select, insert on public.food_log, public.nutrition_goals to service_role;
-- Die Person fehlt in den Listen: Sie lässt sich weder mitschicken noch ändern. Beim Eintrag lassen sich nur Menge und Zeit ändern.
grant select, delete,
  insert (id, occurred_at, time_zone, name, amount, unit, water, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt),
  update (occurred_at, time_zone, amount)
  on public.food_log to authenticated;
grant select, delete,
  insert (kcal, protein, fat, carbohydrates, water),
  update (kcal, protein, fat, carbohydrates, water)
  on public.nutrition_goals to authenticated;

create policy "eigene Zeilen lesen" on public.food_log for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.food_log for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.food_log for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.food_log for delete to authenticated using (person_id = (select public.current_person()));

create policy "eigene Zeilen lesen" on public.nutrition_goals for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.nutrition_goals for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.nutrition_goals for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.nutrition_goals for delete to authenticated using (person_id = (select public.current_person()));

-- Beide wie in 20270104000000, ergänzt um die neuen Tabellen.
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
    'food_log', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.occurred_at, t.id), '[]') from public.food_log t),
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
  delete from public.nutrition_goals where person_id = public.current_person();
  delete from public.reminders where person_id = public.current_person();
  delete from public.push_devices where person_id = public.current_person();
  delete from public.settings where person_id = public.current_person();
end;
$$;
