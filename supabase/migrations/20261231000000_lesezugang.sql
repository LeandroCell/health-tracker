-- Aufgabe 1.12: Ein eigenes Programm, etwa ein Dashboard, liest die Werte einer Person. Ändern kann es nichts.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Konto“ nicht anzeigen.

create table public.read_keys (
  -- Nur die SHA-256-Prüfsumme. Der Schlüssel selbst steht nirgends.
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  person_id uuid not null default public.current_person(),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_read_at timestamptz,
  -- Bremse: Beginn der laufenden zehn Minuten und Abrufe seitdem.
  window_start timestamptz not null default now(),
  window_count integer not null default 0
);

alter table public.read_keys enable row level security;

revoke all on public.read_keys from public, anon, authenticated, service_role;
grant select, delete, insert (key_hash), update (revoked_at) on public.read_keys to authenticated;
grant select, update (last_read_at, window_start, window_count) on public.read_keys to service_role;

create policy "eigene Zeilen lesen" on public.read_keys for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Schlüssel anlegen" on public.read_keys for insert to authenticated with check (person_id = (select public.current_person()));
-- Nur in eine Richtung: Ein gesperrter Schlüssel lässt sich nicht wieder freigeben.
create policy "eigene Schlüssel sperren" on public.read_keys for update to authenticated
  using (person_id = (select public.current_person()) and revoked_at is null)
  with check (person_id = (select public.current_person()) and revoked_at is not null);
create policy "eigene Zeilen löschen" on public.read_keys for delete to authenticated using (person_id = (select public.current_person()));

-- Prüft den Schlüssel, zählt den Abruf und liest, alles in einem Schritt. Die Person kommt nur aus dem Schlüssel.
-- Leer, wenn der Schlüssel unbekannt oder gesperrt ist. {"limited": true} nach 60 Abrufen in zehn Minuten.
-- Eine neue Tabelle erscheint hier nur, wenn sie jemand ausdrücklich einträgt.
create function public.read_values(p_key_hash text, p_from date, p_to date) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_person uuid;
  v_count integer;
begin
  -- Das Ändern sperrt die Zeile: Gleichzeitige Abrufe zählen richtig, Sperren und Löschen warten oder gelten schon.
  -- Kein automatischer Test: PGlite kennt nur eine Verbindung. Von Hand mit Postgres 15 und 17 geprüft.
  update public.read_keys set
    window_start = case when window_start > now() - interval '10 minutes' then window_start else now() end,
    window_count = case when window_start > now() - interval '10 minutes' then least(window_count, 60) + 1 else 1 end,
    last_read_at = case when window_start > now() - interval '10 minutes' and window_count >= 60 then last_read_at else now() end
  where key_hash = p_key_hash and revoked_at is null
  returning person_id, window_count into v_person, v_count;

  if v_person is null then
    return null;
  end if;
  if v_count > 60 then
    return jsonb_build_object('limited', true);
  end if;

  -- Eine einzige Abfrage: So passen alle Listen zum selben Stand, und nichts endet nach 1000 Zeilen.
  return (select jsonb_build_object(
    -- Noch alle Quellen. Welche gilt, entscheidet die App an einer einzigen Stelle (heute/werte.ts).
    'metrics', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'metric', metric, 'source', source, 'value', value) order by day, metric, source), '[]')
      from public.daily_metrics
      where person_id = v_person and day between p_from and p_to
        and metric in ('sleep_minutes', 'resting_hr', 'hrv_sdnn', 'hrv_garmin', 'steps')
    ),
    -- Eine Nacht geht am Ort von 18 bis 18 Uhr und zählt zum Tag des Aufwachens, wie in 20261230000000.
    'segments', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', night,
        'start', to_char(start_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'end', to_char(end_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'phase', phase, 'source', source
      ) order by start_at, phase), '[]')
      from (select s.*, ((start_at at time zone time_zone) + interval '6 hours')::date as night from public.sleep_segments s where person_id = v_person) as slept
      where night between p_from and p_to
    ),
    -- Keine Notiz, keine Fotos, keine Einschätzung. Umfänge nur, wenn sicher selbst gemessen.
    'weights', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'weight', weight, 'measurements', (
        select coalesce(jsonb_object_agg(part, details -> 'm' -> part), '{}')
        from unnest(array['neck', 'chest', 'waist', 'hip', 'arm', 'forearm', 'thigh', 'calf']) as part
        where details -> 'src' ->> part = 'tape' and jsonb_typeof(details -> 'm' -> part) = 'number'
      )) order by day), '[]')
      from public.weight_entries
      where person_id = v_person and day between p_from and p_to
    ),
    'goal', (select goal from public.weight_profile where person_id = v_person)
  ));
end;
$$;

revoke execute on function public.read_values(text, date, date) from public, anon, authenticated;
grant execute on function public.read_values(text, date, date) to service_role;

-- Beide wie in 20261229000000, ergänzt um die neue Tabelle.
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
    'read_keys', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.key_hash), '[]') from public.read_keys t)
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
end;
$$;
