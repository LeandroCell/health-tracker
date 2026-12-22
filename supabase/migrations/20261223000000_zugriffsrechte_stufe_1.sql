-- Aufgabe 1.2: Zugriffsregeln für angemeldete Personen und die Tabelle für Schlafphasen.
-- Lesen darf jeder nur eigene Zeilen, und nur nach der Anmeldung mit zweitem Faktor.
-- Schreiben darf weiterhin nur der Server. Weitere Tabellen kommen mit der Stufe, die sie braucht.

create table public.sleep_segments (
  person_id uuid not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  phase text not null check (phase in ('awake', 'core', 'deep', 'rem', 'unspecified')),
  source text not null check (source in ('apple', 'garmin', 'manual')),
  time_zone text not null,
  updated_at timestamptz not null default now(),
  primary key (person_id, start_at, phase),
  check (end_at > start_at)
);

alter table public.sleep_segments enable row level security;

-- Neue Tabellen sind sonst je nach Projekt für alle erreichbar.
revoke all on public.sleep_segments from public, anon, authenticated, service_role;
grant select, insert, update on public.sleep_segments to service_role;

-- Die angemeldete Person. Leer, solange der zweite Faktor fehlt (aal2 = Passwort und Code geprüft).
-- person_id ist ab jetzt die Kennung des Kontos bei Supabase.
create function public.current_person() returns uuid
language sql stable set search_path = '' as $$
  select auth.uid() where auth.jwt() ->> 'aal' = 'aal2';
$$;

revoke execute on function public.current_person() from public, anon, service_role;
grant execute on function public.current_person() to authenticated;

-- „(select …)“ berechnet die Person einmal pro Abfrage statt einmal pro Zeile.
create policy "eigene Zeilen lesen" on public.daily_metrics for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen lesen" on public.sleep_segments for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen lesen" on public.sync_runs for select to authenticated using (person_id = (select public.current_person()));

-- ingest_keys bleibt verschlossen, bis 1.6 festlegt, was die App davon zeigt.
grant select on public.daily_metrics, public.sleep_segments, public.sync_runs to authenticated;
