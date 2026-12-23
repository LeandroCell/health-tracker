-- Aufgabe 3.5: Minuten für Atemübung und Meditation im Tagebuch.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Tagebuch“ nicht anzeigen.
-- Herunterladen, Löschen und Sicherung lesen ganze Zeilen und enthalten die neuen Spalten von selbst.

alter table public.entries
  add column breathing_minutes smallint check (breathing_minutes between 1 and 240),
  add column meditation_minutes smallint check (meditation_minutes between 1 and 240);

-- Ein Eintrag darf auch nur aus Minuten bestehen. Sonst wie in 20261227000000.
alter table public.entries
  drop constraint entries_check,
  add constraint entries_check check (
    num_nonnulls(mood, energy, stress, caffeine_mg, alcohol_drinks, breathing_minutes, meditation_minutes, note) > 0 or custom <> '{}'
  );

grant insert (breathing_minutes, meditation_minutes), update (breathing_minutes, meditation_minutes) on public.entries to authenticated;
