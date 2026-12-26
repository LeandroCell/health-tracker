-- Aufgabe 6.1: Freigaben je Messwert. Anfangs ist nichts freigegeben, zurücknehmen geht jederzeit.
-- Ohne bestandenen Angriffstest (6.2) nicht in health-echt ausführen, siehe tasks/todo.md.

-- Das Gewicht fehlt: Was in der App eingetragen ist, steht mit Notizen und Maßen in weight_entries, und eine Regel öffnet immer die ganze Zeile.
-- Eine Zeile heißt: Diesen Messwert dürfen die anderen Konten der App lesen, alle Tage. Keine Zeile heißt: nicht freigegeben.
create table public.shares (
  person_id uuid not null default public.current_person(),
  metric text not null check (metric in ('steps', 'resting_hr', 'hrv_sdnn', 'hrv_garmin', 'sleep_minutes')),
  created_at timestamptz not null default now(),
  primary key (person_id, metric)
);

alter table public.shares enable row level security;

revoke all on public.shares from public, anon, authenticated, service_role;
-- Der Server bekommt nichts: Freigaben stehen nicht in der Sicherung, sonst machte das Zurückspielen eine Rücknahme rückgängig.
grant select, delete, insert (metric) on public.shares to authenticated;

create policy "eigene Zeilen lesen" on public.shares for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.shares for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.shares for delete to authenticated using (person_id = (select public.current_person()));

-- Fremde Zeilen sind nur sichtbar, während shared_values() läuft. Sonst mischten sich fremde Werte in jede Seite,
-- denn alle anderen Abfragen verlassen sich darauf, nur eigene Zeilen zu bekommen.
-- Der Schalter allein öffnet nichts: Ohne Freigabe bleibt jede fremde Zeile unsichtbar.
create policy "Freigaben beim Vergleich lesen" on public.shares for select to authenticated
  using ((select current_setting('app.shared', true)) = 'on' and (select public.current_person()) is not null);
create policy "freigegebene Zeilen beim Vergleich lesen" on public.daily_metrics for select to authenticated
  using ((select current_setting('app.shared', true)) = 'on' and (select public.current_person()) is not null
    and exists (select from public.shares s where s.person_id = daily_metrics.person_id and s.metric = daily_metrics.metric));

-- Was andere freigegeben haben, ohne eigene Werte. Läuft mit den Rechten der angemeldeten Person.
-- Eine einzige Antwort statt vieler Zeilen: Mehr als 1000 Zeilen schnitte die Data API unbemerkt ab.
create function public.shared_values(p_from date, p_to date) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_values jsonb;
begin
  perform set_config('app.shared', 'on', true);
  select coalesce(jsonb_agg(jsonb_build_object('person', d.person_id, 'metric', d.metric, 'day', d.day, 'source', d.source, 'value', d.value)
    order by d.person_id, d.metric, d.day, d.source), '[]') into v_values
  from public.daily_metrics d where d.person_id <> public.current_person() and d.day between p_from and p_to;
  perform set_config('app.shared', 'off', true);
  return v_values;
end;
$$;
revoke execute on function public.shared_values(date, date) from public, anon, service_role;
grant execute on function public.shared_values(date, date) to authenticated;

-- Beide wie in 20270108000000, ergänzt um die Freigaben.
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
    'nutrition_goals', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id'), '[]') from public.nutrition_goals t),
    'recipes', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.recipes t),
    'recipe_items', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.recipe_id, t.position, t.id), '[]') from public.recipe_items t),
    'shopping_items', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.shopping_items t),
    'sync_runs', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.received_at, t.id), '[]') from public.sync_runs t),
    'ingest_keys', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.key_hash), '[]') from public.ingest_keys t),
    'read_keys', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.key_hash), '[]') from public.read_keys t),
    'reminders', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id'), '[]') from public.reminders t),
    'push_devices', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.push_devices t),
    'settings', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id'), '[]') from public.settings t),
    'shares', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.metric), '[]') from public.shares t)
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
  -- Zuerst die Freigaben, danach die Werte.
  delete from public.shares where person_id = public.current_person();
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
  delete from public.nutrition_goals where person_id = public.current_person();
  delete from public.recipe_items where person_id = public.current_person();
  delete from public.recipes where person_id = public.current_person();
  delete from public.shopping_items where person_id = public.current_person();
  delete from public.reminders where person_id = public.current_person();
  delete from public.push_devices where person_id = public.current_person();
  delete from public.settings where person_id = public.current_person();
end;
$$;
