-- Aufgabe 0.5: Empfang für Stufe 0.
-- Aufgabe 1.2 ergänzt die übrigen Tabellen und die Zugriffsregeln für angemeldete Personen.
-- Bis dahin kommt nur der Server heran (Rolle service_role).

create table public.ingest_keys (
  -- Nur die SHA-256-Prüfsumme. Der Schlüssel selbst steht nirgends.
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  person_id uuid not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null,
  received_at timestamptz not null default now(),
  accepted_count integer not null,
  rejected_count integer not null
);

create table public.daily_metrics (
  person_id uuid not null,
  day date not null,
  metric text not null check (metric in ('steps', 'resting_hr', 'hrv_sdnn', 'hrv_garmin', 'sleep_minutes', 'weight')),
  source text not null check (source in ('apple', 'garmin', 'manual')),
  value double precision not null check (value > 0),
  time_zone text not null,
  updated_at timestamptz not null default now(),
  primary key (person_id, day, metric, source)
);

alter table public.ingest_keys enable row level security;
alter table public.sync_runs enable row level security;
alter table public.daily_metrics enable row level security;

-- Wem gehört der Schlüssel? Leer, wenn unbekannt oder gesperrt.
create function public.ingest_person(p_key_hash text) returns uuid
language sql stable set search_path = '' as $$
  select person_id from public.ingest_keys where key_hash = p_key_hash and revoked_at is null;
$$;

-- Speichert eine Übertragung ganz oder gar nicht. Die Person kommt nur aus dem Schlüssel.
-- Leer, wenn der Schlüssel inzwischen gesperrt wurde.
create function public.save_ingest(p_key_hash text, p_time_zone text, p_metrics jsonb, p_rejected_count integer) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_person uuid := public.ingest_person(p_key_hash);
  v_run uuid;
begin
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

-- Neue Tabellen und Funktionen sind sonst je nach Projekt für alle erreichbar.
revoke all on public.ingest_keys, public.sync_runs, public.daily_metrics from public, anon, authenticated, service_role;
revoke execute on function public.ingest_person(text), public.save_ingest(text, text, jsonb, integer) from public, anon, authenticated;

grant select on public.ingest_keys to service_role;
grant select, insert on public.sync_runs to service_role;
grant select, insert, update on public.daily_metrics to service_role;
grant execute on function public.ingest_person(text), public.save_ingest(text, text, jsonb, integer) to service_role;
