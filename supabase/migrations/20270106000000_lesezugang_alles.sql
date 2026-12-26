-- Ergänzung zu Aufgabe 1.12: Der Lesezugang liefert alle Daten der eigenen Person, auch Tagebuch, Notizen und Gewohnheiten.
-- Vor dem Veröffentlichen der App ausführen, sonst antwortet GET /api/read mit einer Störung. Gespeicherte Werte ändert die Datei nicht.
-- Bis die neue App online ist, kommt nichts Zusätzliches heraus: Die bisherige nennt jedes Feld einzeln.

-- Wie in 20261231000000, ergänzt ab 'otherMetrics'. Rechte und Schlüssel bleiben, wie sie sind.
-- Es fehlen absichtlich: Schlüssel, Geräte für Mitteilungen, Fotos und Technisches wie Übertragungen.
-- Eine neue Tabelle erscheint hier nur, wenn sie jemand ausdrücklich einträgt. tests/unit/lesezugang.test.ts verlangt die Entscheidung.
create or replace function public.read_values(p_key_hash text, p_from date, p_to date) returns jsonb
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
    -- Umfänge nur, wenn sicher selbst gemessen. Die übrigen stehen mit ihrer Herkunft in 'weightDetails'.
    'weights', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'weight', weight, 'measurements', (
        select coalesce(jsonb_object_agg(part, details -> 'm' -> part), '{}')
        from unnest(array['neck', 'chest', 'waist', 'hip', 'arm', 'forearm', 'thigh', 'calf']) as part
        where details -> 'src' ->> part = 'tape' and jsonb_typeof(details -> 'm' -> part) = 'number'
      )) order by day), '[]')
      from public.weight_entries
      where person_id = v_person and day between p_from and p_to
    ),
    'goal', (select goal from public.weight_profile where person_id = v_person),

    'otherMetrics', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'metric', metric, 'source', source, 'value', value) order by day, metric, source), '[]')
      from public.daily_metrics
      where person_id = v_person and day between p_from and p_to
        and metric not in ('sleep_minutes', 'resting_hr', 'hrv_sdnn', 'hrv_garmin', 'steps')
    ),
    -- Je Tag und Messwert zusammengefasst, sonst stünden dieselben Angaben bis zu 25-mal da.
    'healthValues', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'metric', metric, 'source', source, 'unit', unit, 'timeZone', time_zone, 'values', hours) order by day, metric, source, unit, time_zone), '[]')
      from (
        select day, metric, source, unit, time_zone, jsonb_agg(jsonb_build_object(
          'hour', hour, 'samples', samples, 'total', total, 'minimum', minimum, 'average', average, 'maximum', maximum
        ) order by hour) as hours
        from public.health_values
        where person_id = v_person and day between p_from and p_to
        group by day, metric, source, unit, time_zone
      ) as grouped
    ),
    -- Fotos fehlen, auch ihre Kennungen. Die Form von details prüft nur die App, deshalb hier jede Angabe vor dem Auspacken.
    'weightDetails', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', day, 'note', nullif(note, ''),
        'otherMeasurements', (
          select coalesce(jsonb_object_agg(part, jsonb_build_object(
            'value', details -> 'm' -> part, 'origin', case when details -> 'src' ->> part = 'claude' then 'photo' else 'unknown' end
          )), '{}')
          from unnest(array['neck', 'chest', 'waist', 'hip', 'arm', 'forearm', 'thigh', 'calf']) as part
          where details -> 'src' ->> part is distinct from 'tape' and jsonb_typeof(details -> 'm' -> part) = 'number'
        ),
        'photoLines', (
          select coalesce(jsonb_object_agg(part, details -> 'marks' -> part), '{}')
          from unnest(array['neck', 'chest', 'waist', 'hip', 'arm', 'forearm', 'thigh', 'calf']) as part
          where jsonb_typeof(details -> 'marks' -> part) = 'array'
        ),
        'assessments', (
          select coalesce(jsonb_agg(jsonb_build_object('region', look -> 'r', 'rating', look -> 's', 'text', look -> 't') order by position), '[]')
          from jsonb_array_elements(case when jsonb_typeof(details -> 'look') = 'array' then details -> 'look' else '[]' end) with ordinality as item (look, position)
          where coalesce(jsonb_typeof(look -> 'r'), 'null') in ('string', 'null') and coalesce(jsonb_typeof(look -> 's'), 'null') in ('number', 'null')
            and coalesce(jsonb_typeof(look -> 't'), 'null') in ('string', 'null')
        )
      ) order by day), '[]')
      from public.weight_entries
      where person_id = v_person and day between p_from and p_to
    ),
    'weightProfile', (select jsonb_build_object('height', height, 'age', age, 'goalIsAutomatic', goal_is_normal) from public.weight_profile where person_id = v_person),
    -- Einen Tag Spielraum auf beiden Seiten. Welcher Tag am Ort des Eintrags war, rechnet die App aus: Eine Zeitzone,
    -- die Postgres nicht kennt, würde hier den ganzen Abruf stören.
    'entries', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'occurredAt', to_char(occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'timeZone', time_zone,
        'mood', mood, 'energy', energy, 'stress', stress, 'caffeineMg', caffeine_mg, 'alcoholDrinks', alcohol_drinks,
        'breathingMinutes', breathing_minutes, 'meditationMinutes', meditation_minutes, 'note', note,
        'custom', (select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(custom) where jsonb_typeof(value) in ('number', 'boolean'))
      ) order by occurred_at, id), '[]')
      from public.entries
      where person_id = v_person
        and occurred_at >= (p_from - 1)::timestamp at time zone 'UTC' and occurred_at < (p_to + 2)::timestamp at time zone 'UTC'
    ),
    'diaryFields', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'type', type,
        'createdAt', to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'archivedAt', to_char(archived_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      ) order by created_at, id), '[]')
      from public.entry_fields where person_id = v_person
    ),
    'habits', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'symbol', symbol, 'weeklyGoal', weekly_goal,
        'createdAt', to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'archivedAt', to_char(archived_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      ) order by created_at, id), '[]')
      from public.habits where person_id = v_person
    ),
    'habitChecks', (
      select coalesce(jsonb_agg(jsonb_build_object('habitId', habit_id, 'day', day) order by day, habit_id), '[]')
      from public.habit_checks where person_id = v_person and day between p_from and p_to
    ),
    'foods', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'code', code, 'name', name, 'brand', brand, 'unit', unit,
        'kcal', kcal, 'fat', fat, 'saturatedFat', saturated_fat, 'carbohydrates', carbohydrates, 'sugars', sugars, 'fiber', fiber, 'protein', protein, 'salt', salt
      ) order by created_at, id), '[]')
      from public.foods where person_id = v_person
    ),
    'settings', jsonb_build_object(
      'watch', (select watch from public.settings where person_id = v_person),
      'reminder', (select jsonb_build_object('time', to_char(remind_at, 'HH24:MI'), 'timeZone', time_zone) from public.reminders where person_id = v_person)
    )
  ));
end;
$$;
