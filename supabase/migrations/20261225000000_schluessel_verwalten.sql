-- Aufgabe 1.6: Jeder erstellt und sperrt eigene Schlüssel für den Empfang selbst.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Konto“ nicht anzeigen.

-- Die Person trägt immer die Datenbank ein, sie lässt sich nicht mitschicken.
alter table public.ingest_keys alter column person_id set default public.current_person();

grant select, insert (key_hash), update (revoked_at) on public.ingest_keys to authenticated;

create policy "eigene Zeilen lesen" on public.ingest_keys for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Schlüssel anlegen" on public.ingest_keys for insert to authenticated with check (person_id = (select public.current_person()));
-- Nur in eine Richtung: Ein gesperrter Schlüssel lässt sich nicht wieder freigeben.
create policy "eigene Schlüssel sperren" on public.ingest_keys for update to authenticated
  using (person_id = (select public.current_person()) and revoked_at is null)
  with check (person_id = (select public.current_person()) and revoked_at is not null);
