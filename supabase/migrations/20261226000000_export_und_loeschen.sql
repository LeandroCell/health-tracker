-- Aufgabe 2.6: Jeder lädt alle eigenen Daten herunter oder löscht sie.
-- Neue Tabellen mit persönlichen Daten gehören in beide Funktionen. Ein Test erinnert daran.

grant delete on public.daily_metrics, public.sleep_segments, public.sync_runs, public.ingest_keys to authenticated;

create policy "eigene Zeilen löschen" on public.daily_metrics for delete to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.sleep_segments for delete to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.sync_runs for delete to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.ingest_keys for delete to authenticated using (person_id = (select public.current_person()));

-- Eine einzige Abfrage: Die Data API würde Tabellen nach 1000 Zeilen abschneiden.
-- Welche Zeilen das sind, entscheiden die Zugriffsregeln.
create function public.export_my_data() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'daily_metrics', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.day, t.metric, t.source), '[]') from public.daily_metrics t),
    'sleep_segments', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.start_at, t.phase), '[]') from public.sleep_segments t),
    'sync_runs', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.received_at, t.id), '[]') from public.sync_runs t),
    'ingest_keys', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.key_hash), '[]') from public.ingest_keys t)
  );
$$;

-- Ganz oder gar nicht. Die Schlüssel gehören dazu, sonst füllt der Kurzbefehl am nächsten Morgen alles wieder auf.
create function public.delete_my_data() returns void
language plpgsql set search_path = '' as $$
begin
  -- Wartet auf eine laufende Übertragung, sonst blieben deren Werte stehen.
  lock table public.ingest_keys in access exclusive mode;
  delete from public.ingest_keys where person_id = public.current_person();
  delete from public.daily_metrics where person_id = public.current_person();
  delete from public.sleep_segments where person_id = public.current_person();
  delete from public.sync_runs where person_id = public.current_person();
end;
$$;

revoke execute on function public.export_my_data(), public.delete_my_data() from public, anon, service_role;
grant execute on function public.export_my_data(), public.delete_my_data() to authenticated;
