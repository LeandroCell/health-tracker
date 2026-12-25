-- Aufgabe 1.5, Teil 2: Der Empfang speichert Schlafphasen. Eine gesendete Nacht ersetzt die gespeicherte ganz.
-- Eine Nacht geht am Ort von 18 bis 18 Uhr und zählt zum Tag des Aufwachens, wie im Kurzbefehl.

-- Ersetzen heißt auch löschen: Eine korrigierte Nacht kann weniger Phasen haben als vorher.
grant delete on public.sleep_segments to service_role;

-- Erst entfernen, sonst gäbe es zwei Fassungen und die Data API wüsste nicht, welche gemeint ist.
drop function public.save_ingest(text, text, jsonb, integer);

-- Wie in 20261226000000, dazu die Schlafphasen. Der Vorgabewert lässt Aufrufe ohne Phasen weiter zu.
create function public.save_ingest(p_key_hash text, p_time_zone text, p_metrics jsonb, p_rejected_count integer, p_sleep_segments jsonb default '[]') returns uuid
language plpgsql set search_path = '' as $$
declare
  v_person uuid;
  v_run uuid;
  v_segments jsonb;
  v_nights jsonb;
begin
  lock table public.ingest_keys in access share mode;
  v_person := public.ingest_person(p_key_hash);
  if v_person is null then
    return null;
  end if;

  insert into public.sync_runs (person_id, accepted_count, rejected_count)
  values (v_person, jsonb_array_length(p_metrics) + jsonb_array_length(p_sleep_segments), p_rejected_count)
  returning id into v_run;

  if jsonb_array_length(p_sleep_segments) > 0 then
    -- Zwei gleichzeitige Übertragungen einer Person laufen nacheinander, sonst könnten sich ihre Nächte mischen.
    perform pg_advisory_xact_lock(hashtextextended('sleep_segments ' || v_person, 0));
  end if;

  -- v_nights: Minuten je Nacht, ohne Wachzeit. Überschneiden sich Phasen, zählt die Zeit einmal.
  -- Nächte ohne Schlaf oder mit mehr als 24 Stunden fehlen darin und ändern deshalb nichts.
  with incoming as (
    -- Kommt eine Phase doppelt vor, gilt der letzte Eintrag.
    select distinct on (start_at, phase) ((start_at at time zone p_time_zone) + interval '6 hours')::date as day, start_at, end_at, phase
    from (
      select (item ->> 'start')::timestamptz as start_at, (item ->> 'end')::timestamptz as end_at, item ->> 'phase' as phase, position
      from jsonb_array_elements(p_sleep_segments) with ordinality as list (item, position)
    ) as sent
    order by start_at, phase, position desc
  ), nights as (
    select day, round(sum(extract(epoch from upper(span) - lower(span))) / 60) as minutes
    from (select day, range_agg(tstzrange(start_at, end_at)) as asleep from incoming where phase <> 'awake' group by day) as merged, unnest(asleep) as span
    group by day
  )
  select coalesce(jsonb_agg(to_jsonb(incoming)), '[]'), coalesce(jsonb_object_agg(day, minutes), '{}')
  into v_segments, v_nights
  from incoming join nights using (day)
  where minutes between 1 and 1440;

  delete from public.sleep_segments
  using jsonb_object_keys(v_nights) as night
  where person_id = v_person and source = 'apple'
    and start_at >= (night::date - interval '6 hours') at time zone p_time_zone
    and start_at < (night::date + interval '18 hours') at time zone p_time_zone;

  -- Die Quelle gehört nicht zur Eindeutigkeit. Hat Garmin oder ein Mensch genau diese Phase schon eingetragen, bleibt sie.
  insert into public.sleep_segments (person_id, start_at, end_at, phase, source, time_zone)
  select v_person, start_at, end_at, phase, 'apple', p_time_zone
  from jsonb_to_recordset(v_segments) as item (start_at timestamptz, end_at timestamptz, phase text)
  on conflict (person_id, start_at, phase) do nothing;

  -- Kommt ein Tag doppelt vor, gilt der letzte Eintrag. Die feste Reihenfolge
  -- verhindert, dass sich zwei gleichzeitige Übertragungen gegenseitig blockieren.
  -- Die Schlafdauer aus Phasen geht dem mitgeschickten Tageswert vor.
  insert into public.daily_metrics (person_id, day, metric, source, value, time_zone)
  select distinct on (day, metric) v_person, day, metric, 'apple', value, p_time_zone
  from (
    select (item ->> 'day')::date as day, item ->> 'metric' as metric, (item ->> 'value')::double precision as value, position
    from jsonb_array_elements(p_metrics) with ordinality as list (item, position)
    union all
    select key::date, 'sleep_minutes', value::double precision, 9223372036854775807 from jsonb_each_text(v_nights)
  ) as incoming
  order by day, metric, position desc
  on conflict (person_id, day, metric, source)
  do update set value = excluded.value, time_zone = excluded.time_zone, updated_at = now();

  return v_run;
end;
$$;

revoke execute on function public.save_ingest(text, text, jsonb, integer, jsonb) from public, anon, authenticated;
grant execute on function public.save_ingest(text, text, jsonb, integer, jsonb) to service_role;
