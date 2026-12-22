-- Aufgabe 1.3: Anmeldung nur noch mit Passwort, siehe docs/decisions.md.
-- Erst ausführen, wenn beide Konten ein Passwort mit mindestens 16 Zeichen haben.
-- Regeln und Rechte bleiben, nur der Code aus der App ist nicht mehr nötig.
create or replace function public.current_person() returns uuid
language sql stable set search_path = '' as $$
  select auth.uid();
$$;
