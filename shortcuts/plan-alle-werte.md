# Alle Messwerte speichern: Vorschlag für Leandro

Der Kurzbefehl kann seit Fassung 5 jeden der 166 Messwerte aus [health-werte.mjs](health-werte.mjs) schicken. Es fehlt ein Platz dafür. Der Vorschlag braucht eine Tabelle für alle, danach ist für neue Messwerte keine Migration mehr nötig.

**Status:** Entwurf, nicht ausgeführt und nicht getestet. Leandro entscheidet über Tabellen.

## Tabellen

```sql
-- Ein Messwert je Stunde und je Tag. hour = 24 ist der ganze Tag.
create table public.health_values (
  person_id uuid not null,
  type text not null check (length(type) between 1 and 100),
  day date not null,
  hour smallint not null check (hour between 0 and 24),
  samples integer not null check (samples > 0),
  total double precision not null,
  minimum double precision not null,
  average double precision not null,
  maximum double precision not null,
  unit text not null,
  time_zone text not null,
  updated_at timestamptz not null default now(),
  primary key (person_id, type, day, hour)
);

-- Wonach der Server gefragt hat. Kommt keine Antwort, wurde der Wert nie gemessen, und er fragt eine Woche lang nicht mehr.
create table public.health_requests (
  person_id uuid not null,
  type text not null,
  asked_at timestamptz not null,
  answered_at timestamptz,
  primary key (person_id, type)
);
```

- `health_values` ersetzt das geplante `hourly_metrics` mit Minimum, Schnitt und Maximum des Pulses.
- `daily_metrics` und `sleep_segments` bleiben, wie sie sind.
- Dazu gehören dieselben Zugriffsrechte wie bei `daily_metrics`, eine Funktion zum Speichern und beide Tabellen in `export_my_data()` und `delete_my_data()`.
- Einzelne Messungen speichern wir nicht. Das hält uns unter der Gratis-Grenze.

## Warum `health_requests`

Verlangt der Server einen Wert, den es in Health noch nie gab, bricht iOS den Kurzbefehl mit einer Meldung ab. Ohne Gedächtnis käme sie bei jedem Start wieder. Deshalb fragt der Server vorerst nur nach dem Schlaf.

## Reihenfolge

1. Puls, Kalorien, Trainingsminuten, Stehminuten, Strecke, Stockwerke
2. Blutsauerstoff, Atemfrequenz, Handgelenktemperatur, VO2 Max, Gehpuls
3. Gehen, Laufen, Lautstärke, Ereignisse wie Achtsamkeit und Händewaschen
4. Alles Übrige: Ernährung, Symptome, Blutwerte. Nur, was jemand wirklich einträgt

## Tests

- Zählen iPhone und Uhr gleichzeitig, gilt die Uhr. Das iPhone füllt nur Lücken, wie heute bei den Schritten.
- Zahlen mit Komma und mit Punkt, Einheiten des iPhones (km und mi, kcal und kJ).
- Tage mit 23 und 25 Stunden, doppeltes Senden, Konto des anderen, ein nie gemessener Wert.
