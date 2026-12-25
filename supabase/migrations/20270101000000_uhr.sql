-- Aufgabe 1.13: Welche Uhr eine Person trägt. Danach richten sich nur Hinweise in der App, nie Werte.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Konto“ nicht anzeigen.

create table public.settings (
  person_id uuid primary key default public.current_person(),
  watch text not null check (watch in ('apple', 'garmin'))
);

alter table public.settings enable row level security;

revoke all on public.settings from public, anon, authenticated, service_role;
-- Der Server braucht die Tabelle nur für die Sicherung.
grant select, insert on public.settings to service_role;
-- Die Person fehlt in den Listen: Sie lässt sich weder mitschicken noch ändern.
grant select, delete, insert (watch), update (watch) on public.settings to authenticated;

create policy "eigene Zeilen lesen" on public.settings for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.settings for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.settings for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.settings for delete to authenticated using (person_id = (select public.current_person()));

-- Beide wie in 20261231000000, ergänzt um die neue Tabelle.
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
  delete from public.settings where person_id = public.current_person();
end;
$$;
