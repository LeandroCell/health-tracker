-- Aufgabe 1.5, Teil 3: Ein Platz für alle Messwerte aus Health, etwa Puls, Kalorien und Blutsauerstoff.
-- Vor dem Veröffentlichen der App ausführen. Gespeicherte Werte ändert die Datei nicht.
-- Warum so: shortcuts/plan-alle-werte.md

-- Ein Messwert je Stunde und je Tag. Einzelne Messungen speichern wir nicht.
create table public.health_values (
  person_id uuid not null,
  -- Unser eigener Name, etwa heart_rate. Neue Messwerte brauchen keine Migration.
  metric text not null check (metric ~ '^[a-z][a-z0-9_]{0,59}$'),
  source text not null check (source in ('apple', 'garmin', 'manual')),
  day date not null check (day >= '2000-01-01'),
  -- Stunde am Ort, 24 ist der ganze Tag. Im Herbst fallen zwei Stunden in eine Zeile.
  hour smallint not null check (hour between 0 and 24),
  samples integer not null check (samples > 0),
  total double precision not null,
  minimum double precision not null,
  average double precision not null,
  maximum double precision not null,
  unit text not null check (char_length(unit) between 1 and 20),
  time_zone text not null,
  updated_at timestamptz not null default now(),
  primary key (person_id, metric, day, hour, source),
  check (minimum <= maximum)
);

-- Wonach der Server den Kurzbefehl gefragt hat. Kam nie eine Antwort, gibt es den Messwert in Health vermutlich nicht.
-- misses: So oft kam seit den letzten Messungen nichts, also gar keine Antwort oder eine leere. 0 heißt: Messungen sind da.
create table public.health_requests (
  person_id uuid not null,
  metric text not null check (metric ~ '^[a-z][a-z0-9_]{0,59}$'),
  day date not null,
  asked_at timestamptz not null default now(),
  answered_at timestamptz,
  misses integer not null default 0 check (misses >= 0),
  primary key (person_id, metric, day)
);

alter table public.health_values enable row level security;
alter table public.health_requests enable row level security;

revoke all on public.health_values, public.health_requests from public, anon, authenticated, service_role;
-- Ersetzen heißt auch löschen, wie bei den Schlafphasen.
grant select, insert, delete on public.health_values to service_role;
grant select, insert, update on public.health_requests to service_role;
grant select, delete on public.health_values, public.health_requests to authenticated;

create policy "eigene Zeilen lesen" on public.health_values for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.health_values for delete to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen lesen" on public.health_requests for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.health_requests for delete to authenticated using (person_id = (select public.current_person()));

-- Vermerkt, wonach der Server gleich fragt. Eine frühere Antwort bleibt stehen. Falsch, wenn der Schlüssel gesperrt ist.
create function public.ask_health_values(p_key_hash text, p_day date, p_metrics text[]) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_person uuid;
begin
  -- Löschen und Übertragung warten aufeinander, siehe 20261226000000.
  lock table public.ingest_keys in access share mode;
  v_person := public.ingest_person(p_key_hash);
  if v_person is null then
    return false;
  end if;
  insert into public.health_requests as asked (person_id, metric, day, misses)
  select distinct v_person, metric, p_day, 1 from unnest(p_metrics) as metric order by metric
  on conflict (person_id, metric, day) do update set asked_at = now(), misses = asked.misses + 1;
  return true;
end;
$$;

-- Ersetzt einen Tag eines Messwerts. p_hours: [{ hour, samples, total, minimum, maximum }], jede Stunde höchstens einmal.
-- Den ganzen Tag rechnet die Datenbank daraus. Leere Listen löschen nichts und zählen nicht als Übertragung:
-- Ein gesperrtes iPhone findet manchmal keine Messungen. Falsch, wenn der Schlüssel gesperrt ist.
create function public.save_health_values(p_key_hash text, p_time_zone text, p_metric text, p_day date, p_unit text, p_hours jsonb) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_person uuid;
  v_misses integer := case when jsonb_array_length(p_hours) > 0 then 0 else 1 end;
begin
  lock table public.ingest_keys in access share mode;
  v_person := public.ingest_person(p_key_hash);
  if v_person is null then
    return false;
  end if;

  if jsonb_array_length(p_hours) > 0 then
    insert into public.sync_runs (person_id, accepted_count, rejected_count) values (v_person, jsonb_array_length(p_hours), 0);
    -- Zwei gleichzeitige Übertragungen einer Person laufen nacheinander, sonst könnten sich ihre Stunden mischen.
    perform pg_advisory_xact_lock(hashtextextended('health_values ' || v_person, 0));
    delete from public.health_values where person_id = v_person and metric = p_metric and day = p_day and source = 'apple';
    with hours as (
      select * from jsonb_to_recordset(p_hours) as item (hour smallint, samples integer, total double precision, minimum double precision, maximum double precision)
    ), all_rows as (
      select * from hours
      union all
      select 24, sum(samples), sum(total), min(minimum), max(maximum) from hours
    )
    insert into public.health_values (person_id, metric, source, day, hour, samples, total, minimum, average, maximum, unit, time_zone)
    select v_person, p_metric, 'apple', p_day, hour, samples, total, minimum, total / samples, maximum, p_unit, p_time_zone from all_rows;
  end if;

  insert into public.health_requests as asked (person_id, metric, day, answered_at, misses) values (v_person, p_metric, p_day, now(), v_misses)
  on conflict (person_id, metric, day) do update set answered_at = now(), misses = case when v_misses = 0 then 0 else greatest(asked.misses, 1) end;
  return true;
end;
$$;

revoke execute on function public.ask_health_values(text, date, text[]), public.save_health_values(text, text, text, date, text, jsonb) from public, anon, authenticated;
grant execute on function public.ask_health_values(text, date, text[]), public.save_health_values(text, text, text, date, text, jsonb) to service_role;

-- Beide wie in 20270104000000, ergänzt um die neuen Tabellen.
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
  delete from public.reminders where person_id = public.current_person();
  delete from public.push_devices where person_id = public.current_person();
  delete from public.settings where person_id = public.current_person();
end;
$$;
