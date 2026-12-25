-- Aufgabe 3.3: Tägliche Erinnerung ans Eintragen.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Konto“ nicht anzeigen.

-- Erinnert wird nur, wer auch ein Gerät angemeldet hat. Nach dem Ausschalten bleibt die Zeile, sonst ginge last_day verloren.
create table public.reminders (
  person_id uuid primary key default public.current_person(),
  -- Der Server sieht alle 15 Minuten nach. Nach 23:30 könnte der Tag vorher zu Ende sein.
  remind_at time(0) not null check (remind_at <= '23:30'),
  -- Eine unbekannte Zeitzone würde sonst später die Erinnerungen aller stoppen. Hier scheitert sie schon beim Speichern.
  time_zone text not null check (char_length(time_zone) between 1 and 64 and (timestamptz '2026-01-01T00:00:00Z' at time zone time_zone) is not null),
  last_day date
);

-- Adressen, über die Apple, Google, Microsoft oder Mozilla ein Gerät erreichen. Der Server ruft sie auf, deshalb sind nur diese Anbieter erlaubt.
create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null default public.current_person(),
  endpoint text not null unique check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/[!-~]+$'
  ),
  created_at timestamptz not null default now()
);

alter table public.reminders enable row level security;
alter table public.push_devices enable row level security;

revoke all on public.reminders, public.push_devices from public, anon, authenticated, service_role;
-- Einfügen braucht der Server nur, um eine Sicherung zurückzuspielen. Geräte sind darin nicht enthalten, man meldet sie neu an.
grant select, insert, update (last_day) on public.reminders to service_role;
grant select, delete on public.push_devices to service_role;
-- Die Person fehlt in den Listen: Sie lässt sich weder mitschicken noch ändern.
grant select, delete, insert (remind_at, time_zone), update (remind_at, time_zone) on public.reminders to authenticated;
grant select, delete, insert (endpoint) on public.push_devices to authenticated;

create policy "eigene Zeilen lesen" on public.reminders for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.reminders for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.reminders for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.reminders for delete to authenticated using (person_id = (select public.current_person()));

create policy "eigene Zeilen lesen" on public.push_devices for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.push_devices for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.push_devices for delete to authenticated using (person_id = (select public.current_person()));

-- Die Geräte aller Personen, die jetzt eine Erinnerung bekommen, und merkt sich den Tag dabei gleich.
-- So kommt auch bei zwei gleichzeitigen Aufrufen höchstens eine am Tag. Klappt die Zustellung nicht, fällt sie aus.
create function public.take_due_reminders(p_now timestamptz default now()) returns jsonb
language sql set search_path = '' as $$
  with due as (
    update public.reminders r set last_day = (p_now at time zone r.time_zone)::date
    where (p_now at time zone r.time_zone)::time - r.remind_at between interval '0' and interval '2 hours'
      and r.last_day is distinct from (p_now at time zone r.time_zone)::date
      and exists (select 1 from public.push_devices d where d.person_id = r.person_id)
      -- Wer heute schon etwas ins Tagebuch geschrieben hat, braucht keine Erinnerung.
      -- Umgerechnet werden nur die Tagesgrenzen: Ein einzelner Eintrag mit unmöglichem Datum würde sonst alle Erinnerungen stoppen.
      and not exists (
        select 1 from public.entries e
        where e.person_id = r.person_id
          and e.occurred_at >= (p_now at time zone r.time_zone)::date::timestamp at time zone r.time_zone
          and e.occurred_at < ((p_now at time zone r.time_zone)::date + 1)::timestamp at time zone r.time_zone
      )
    returning r.person_id, (r.last_day + 1)::timestamp at time zone r.time_zone as midnight
  )
  -- seconds: So lange darf die Zustellung dauern, wenn das Gerät aus ist. Nach Mitternacht käme sie am falschen Tag.
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'endpoint', d.endpoint, 'seconds', least(7200, ceil(extract(epoch from due.midnight - p_now))::int))), '[]')
  from due cross join lateral (
    -- Mehr hat niemand. Ohne Grenze könnte ein Konto den Versand für alle aufhalten.
    select id, endpoint from public.push_devices where person_id = due.person_id order by created_at desc, id limit 10
  ) d;
$$;
revoke execute on function public.take_due_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.take_due_reminders(timestamptz) to service_role;

-- Geräte, die ihr Anbieter nicht mehr kennt. Gibt zurück, wie viele es waren.
create function public.forget_push_devices(p_ids uuid[]) returns bigint
language sql set search_path = '' as $$
  with gone as (delete from public.push_devices where id = any (p_ids) returning id) select count(*) from gone;
$$;
revoke execute on function public.forget_push_devices(uuid[]) from public, anon, authenticated;
grant execute on function public.forget_push_devices(uuid[]) to service_role;

-- Beide wie in 20270102000000, ergänzt um die neuen Tabellen.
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
  delete from public.reminders where person_id = public.current_person();
  delete from public.push_devices where person_id = public.current_person();
  delete from public.settings where person_id = public.current_person();
end;
$$;
