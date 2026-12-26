-- Aufgabe 5.3: Eigene Rezepte und die Einkaufsliste.
-- Vor dem Veröffentlichen der App ausführen, sonst lässt sich die Seite „Ernährung“ nicht laden.
-- Jede Person sieht, ändert und löscht nur eigene Zeilen.

create table public.recipes (
  id uuid primary key,
  person_id uuid not null default public.current_person(),
  name text not null check (char_length(name) between 1 and 100),
  -- Für so viele Portionen gelten die Mengen. Ein Rezept mit einer Portion ist eine Vorlage, etwa fürs Frühstück.
  portions smallint not null default 1 check (portions between 1 and 50),
  created_at timestamptz not null default now(),
  unique (id, person_id)
);
create index recipes_person on public.recipes (person_id);

-- Name und Nährwerte sind eine Kopie wie im Tagesprotokoll. Löscht jemand das Produkt, bleibt das Rezept vollständig.
create table public.recipe_items (
  recipe_id uuid not null,
  -- Bleibt beim Ändern gleich. An der Stelle ließe sich eine Zutat nicht erkennen: Die verschiebt sich.
  id uuid not null,
  person_id uuid not null default public.current_person(),
  position smallint not null check (position between 0 and 39),
  name text not null check (char_length(name) between 1 and 100),
  -- Menge in `unit` für alle Portionen zusammen. Die Nährwerte gelten je 100 davon. Leer heißt unbekannt, nie 0.
  amount numeric(5, 1) not null check (amount > 0 and amount <= 5000),
  unit text not null default 'g' check (unit in ('g', 'ml')),
  kcal numeric(5, 1) check (kcal between 0 and 900),
  fat numeric(5, 2) check (fat between 0 and 100),
  saturated_fat numeric(5, 2) check (saturated_fat between 0 and 100),
  carbohydrates numeric(5, 2) check (carbohydrates between 0 and 100),
  sugars numeric(5, 2) check (sugars between 0 and 100),
  fiber numeric(5, 2) check (fiber between 0 and 100),
  protein numeric(5, 2) check (protein between 0 and 100),
  salt numeric(5, 2) check (salt between 0 and 100),
  primary key (recipe_id, id),
  -- Mit der Person: Eine Zutat kann nie an das Rezept des anderen geraten.
  foreign key (recipe_id, person_id) references public.recipes (id, person_id) on update cascade on delete cascade,
  check (saturated_fat <= fat),
  check (sugars <= carbohydrates)
);
create index recipe_items_person on public.recipe_items (person_id);

-- Ein Einkauf kann auch nur aus einem Namen bestehen.
create table public.shopping_items (
  id uuid primary key,
  person_id uuid not null default public.current_person(),
  name text not null check (char_length(name) between 1 and 100),
  amount numeric(6, 1) check (amount > 0),
  unit text check (unit in ('g', 'ml')),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nonnulls(amount, unit) <> 1)
);
create index shopping_items_person on public.shopping_items (person_id);

-- Ein eingetragenes Rezept steht mit jeder Zutat einzeln im Tagesprotokoll. g und ml lassen sich nicht zusammenzählen,
-- ohne die Dichte zu schätzen. Der Name und die gemeinsame Kennung halten die Zeilen zusammen.
alter table public.food_log
  add column recipe text check (char_length(recipe) between 1 and 100),
  add column recipe_log uuid,
  add constraint food_log_recipe check (num_nonnulls(recipe, recipe_log) in (0, 2) and not (water and recipe is not null));

alter table public.recipes enable row level security;
alter table public.recipe_items enable row level security;
alter table public.shopping_items enable row level security;

revoke all on public.recipes, public.recipe_items, public.shopping_items from public, anon, authenticated, service_role;
-- Der Server braucht die Tabellen nur für die Sicherung und den Lesezugang.
grant select, insert on public.recipes, public.recipe_items, public.shopping_items to service_role;
-- Die Person fehlt in den Listen: Sie lässt sich weder mitschicken noch ändern.
grant select, delete, insert (id, name, portions), update (name, portions) on public.recipes to authenticated;
grant select, delete, insert (recipe_id, id, position, name, amount, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt) on public.recipe_items to authenticated;
grant select, delete, insert (id, name, amount, unit), update (done) on public.shopping_items to authenticated;
grant insert (recipe, recipe_log) on public.food_log to authenticated;

create policy "eigene Zeilen lesen" on public.recipes for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.recipes for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.recipes for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.recipes for delete to authenticated using (person_id = (select public.current_person()));

create policy "eigene Zeilen lesen" on public.recipe_items for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.recipe_items for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.recipe_items for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.recipe_items for delete to authenticated using (person_id = (select public.current_person()));

create policy "eigene Zeilen lesen" on public.shopping_items for select to authenticated using (person_id = (select public.current_person()));
create policy "eigene Zeilen anlegen" on public.shopping_items for insert to authenticated with check (person_id = (select public.current_person()));
create policy "eigene Zeilen ändern" on public.shopping_items for update to authenticated
  using (person_id = (select public.current_person())) with check (person_id = (select public.current_person()));
create policy "eigene Zeilen löschen" on public.shopping_items for delete to authenticated using (person_id = (select public.current_person()));

-- Speichert ein Rezept mit allen Zutaten in einem Schritt: Es gibt nie ein halbes. Gilt mit den Rechten der angemeldeten Person.
-- Jede Zutat nennt ihre Kennung, ihre Menge und das eigene Produkt (food). Ohne Produkt bleibt die gespeicherte Zutat mit dieser Kennung.
-- Name und Nährwerte liest die Datenbank selbst. Fehlt ein Produkt oder eine Zutat, wird nichts gespeichert (P0002).
-- Dieselbe Änderung ein zweites Mal ergibt dasselbe Rezept.
create function public.save_recipe(p_id uuid, p_name text, p_portions integer, p_items jsonb) returns text
language plpgsql set search_path = '' as $$
declare
  v_items public.recipe_items[];
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 40 then
    raise exception 'Ein Rezept hat 1 bis 40 Zutaten' using errcode = '22023';
  end if;

  -- Zwei Geräte ändern dasselbe Rezept nacheinander, nicht durcheinander.
  insert into public.recipes (id, name, portions) values (p_id, p_name, p_portions)
    on conflict (id) do update set name = excluded.name, portions = excluded.portions;

  select array_agg(row(p_id, (wanted.item ->> 'id')::uuid, public.current_person(), wanted.position - 1, source.name, (wanted.item ->> 'amount')::numeric, source.unit,
    source.kcal, source.fat, source.saturated_fat, source.carbohydrates, source.sugars, source.fiber, source.protein, source.salt)::public.recipe_items order by wanted.position)
  into v_items
  from jsonb_array_elements(p_items) with ordinality as wanted (item, position)
  cross join lateral (
    select name, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt from public.foods
      where id = (wanted.item ->> 'food')::uuid
    union all
    select name, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt from public.recipe_items
      where wanted.item ->> 'food' is null and recipe_id = p_id and recipe_items.id = (wanted.item ->> 'id')::uuid
  ) as source;

  if coalesce(cardinality(v_items), 0) <> jsonb_array_length(p_items) then
    raise exception 'Produkt oder Zutat fehlt' using errcode = 'P0002';
  end if;

  delete from public.recipe_items where recipe_id = p_id;
  insert into public.recipe_items (recipe_id, id, position, name, amount, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt)
    select recipe_id, id, position, name, amount, unit, kcal, fat, saturated_fat, carbohydrates, sugars, fiber, protein, salt from unnest(v_items);
  return 'ok';
end;
$$;
revoke execute on function public.save_recipe(uuid, text, integer, jsonb) from public, anon, service_role;
grant execute on function public.save_recipe(uuid, text, integer, jsonb) to authenticated;

-- Wie in 20270107000000, ergänzt um die neuen Tabellen und Spalten.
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
    'food_log', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.occurred_at, t.id), '[]') from public.food_log t),
    'nutrition_goals', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id'), '[]') from public.nutrition_goals t),
    'recipes', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.recipes t),
    'recipe_items', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.recipe_id, t.position, t.id), '[]') from public.recipe_items t),
    'shopping_items', (select coalesce(jsonb_agg(to_jsonb(t) - 'person_id' order by t.created_at, t.id), '[]') from public.shopping_items t),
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
  delete from public.food_log where person_id = public.current_person();
  delete from public.nutrition_goals where person_id = public.current_person();
  delete from public.recipe_items where person_id = public.current_person();
  delete from public.recipes where person_id = public.current_person();
  delete from public.shopping_items where person_id = public.current_person();
  delete from public.reminders where person_id = public.current_person();
  delete from public.push_devices where person_id = public.current_person();
  delete from public.settings where person_id = public.current_person();
end;
$$;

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
    -- Der Tag am Ort wie bei 'entries'.
    'foodLog', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'occurredAt', to_char(occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'timeZone', time_zone,
        'name', name, 'amount', amount, 'unit', unit, 'water', water, 'recipe', recipe, 'recipeLogId', recipe_log,
        'kcal', kcal, 'fat', fat, 'saturatedFat', saturated_fat, 'carbohydrates', carbohydrates, 'sugars', sugars, 'fiber', fiber, 'protein', protein, 'salt', salt
      ) order by occurred_at, id), '[]')
      from public.food_log
      where person_id = v_person
        and occurred_at >= (p_from - 1)::timestamp at time zone 'UTC' and occurred_at < (p_to + 2)::timestamp at time zone 'UTC'
    ),
    'nutritionGoals', (
      select jsonb_build_object('kcal', kcal, 'protein', protein, 'fat', fat, 'carbohydrates', carbohydrates, 'water', water)
      from public.nutrition_goals where person_id = v_person
    ),
    'recipes', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'portions', portions,
        'createdAt', to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'ingredients', (
          select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'amount', i.amount, 'unit', i.unit,
            'kcal', i.kcal, 'fat', i.fat, 'saturatedFat', i.saturated_fat, 'carbohydrates', i.carbohydrates, 'sugars', i.sugars, 'fiber', i.fiber, 'protein', i.protein, 'salt', i.salt
          ) order by i.position, i.id), '[]')
          from public.recipe_items i where i.recipe_id = r.id and i.person_id = v_person
        )
      ) order by created_at, id), '[]')
      from public.recipes r where person_id = v_person
    ),
    'shoppingItems', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'amount', amount, 'unit', unit, 'done', done,
        'createdAt', to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      ) order by created_at, id), '[]')
      from public.shopping_items where person_id = v_person
    ),
    'settings', jsonb_build_object(
      'watch', (select watch from public.settings where person_id = v_person),
      'reminder', (select jsonb_build_object('time', to_char(remind_at, 'HH24:MI'), 'timeZone', time_zone) from public.reminders where person_id = v_person)
    )
  ));
end;
$$;
