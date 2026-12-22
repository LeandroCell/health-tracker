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
  -- Löschen und Übertragung warten aufeinander, sonst blieben Werte stehen. save_ingest unten gehört dazu.
  -- Kein automatischer Test: PGlite kennt nur eine Verbindung. Von Hand mit Postgres 15 und 17 geprüft.
  lock table public.ingest_keys in access exclusive mode;
  delete from public.ingest_keys where person_id = public.current_person();
  delete from public.daily_metrics where person_id = public.current_person();
  delete from public.sleep_segments where person_id = public.current_person();
  delete from public.sync_runs where person_id = public.current_person();
end;
$$;

-- Wie in 20261222000000, nur wartet die Übertragung jetzt zuerst auf ein laufendes Löschen und sucht die Person
-- erst danach. Vorher hätte sie einen gerade gelöschten Schlüssel noch für gültig gehalten.
create or replace function public.save_ingest(p_key_hash text, p_time_zone text, p_metrics jsonb, p_rejected_count integer) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_person uuid;
  v_run uuid;
begin
  lock table public.ingest_keys in access share mode;
  v_person := public.ingest_person(p_key_hash);
  if v_person is null then
    return null;
  end if;

  insert into public.sync_runs (person_id, accepted_count, rejected_count)
  values (v_person, jsonb_array_length(p_metrics), p_rejected_count)
  returning id into v_run;

  -- Kommt ein Tag doppelt vor, gilt der letzte Eintrag. Die feste Reihenfolge
  -- verhindert, dass sich zwei gleichzeitige Übertragungen gegenseitig blockieren.
  insert into public.daily_metrics (person_id, day, metric, source, value, time_zone)
  select distinct on (day, metric) v_person, day, metric, 'apple', value, p_time_zone
  from (
    select (item ->> 'day')::date as day, item ->> 'metric' as metric, (item ->> 'value')::double precision as value, position
    from jsonb_array_elements(p_metrics) with ordinality as list (item, position)
  ) as incoming
  order by day, metric, position desc
  on conflict (person_id, day, metric, source)
  do update set value = excluded.value, time_zone = excluded.time_zone, updated_at = now();

  return v_run;
end;
$$;

revoke execute on function public.export_my_data(), public.delete_my_data() from public, anon, service_role;
grant execute on function public.export_my_data(), public.delete_my_data() to authenticated;
