/*
 * Reemplaza la taxonomía por la lista final `p_items` ([{skill, category, subcategory, description}]). Todo o nada.
 * Una habilidad que sigue (mismo nombre sin importar mayúsculas ni espacios) conserva su id y todo lo suyo; se
 * actualizan nombre, subcategoría y descripción (vacía = se deja la que tenía).
 * Para cada habilidad que sale, `p_decisions` ({"<id>": "<nombre en la lista final>" | null}) dice a cuál pasa lo
 * suyo o si se quita. Si una que sale se usa y no tiene decisión, no se aplica nada. Las que salen sin uso se borran.
 */
create function public.replace_skill_taxonomy(p_items jsonb, p_decisions jsonb default '{}'::jsonb)
returns jsonb language plpgsql set search_path = public as $$
declare
  v_from uuid[]; v_to uuid[]; v_drop uuid[]; v_exam_ids uuid[]; v_touched uuid[]; v_name text; r record;
  n_kept integer; n_created integer; n_reassigned integer; n_dropped integer;
  n_needs_merged integer := 0; n_needs_deleted integer := 0; n_exams_rescored integer := 0; n_exams_deleted integer := 0;
  n_banks_deleted integer := 0; n_job_titles_cleared integer := 0; n_fulfilled integer := 0; n_groups_removed integer; v_count integer;
begin
  lock table public.skills in exclusive mode;
  perform public.assert_skill_generation_idle();
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'TAXONOMY_EMPTY'; end if;
  if p_decisions is not null and jsonb_typeof(p_decisions) <> 'object' then raise exception 'TAXONOMY_DECISION_INVALID'; end if;

  drop table if exists pg_temp.tx_items, pg_temp.tx_map;
  create temp table tx_items(ord integer, skill text, key text, category text, subcategory text, description text, subcategory_id uuid) on commit drop;
  create temp table tx_map(old_id uuid primary key, old_name text, old_key text, action text, target_key text, new_id uuid) on commit drop;

  insert into tx_items (ord, skill, key, category, subcategory, description)
    select e.ord, btrim(e.value->>'skill'), lower(btrim(e.value->>'skill')), btrim(e.value->>'category'),
           btrim(e.value->>'subcategory'), coalesce(btrim(e.value->>'description'), '')
      from jsonb_array_elements(p_items) with ordinality e(value, ord);
  if exists (select 1 from tx_items where coalesce(skill, '') = '' or coalesce(category, '') = '' or coalesce(subcategory, '') = ''
             or length(skill) > 160 or length(category) > 120 or length(subcategory) > 120 or length(description) > 2000) then
    raise exception 'TAXONOMY_INVALID_ROW';
  end if;
  select min(skill) into v_name from tx_items group by key having count(*) > 1 limit 1;
  if v_name is not null then raise exception 'TAXONOMY_DUPLICATE_SKILL: %', v_name; end if;

  -- Qué pasa con cada habilidad actual.
  insert into tx_map (old_id, old_name, old_key) select id, name, lower(btrim(name)) from public.skills;
  update tx_map m set action = 'kept', new_id = m.old_id from tx_items i where i.key = m.old_key;
  for r in select d.key as id_text, d.value from jsonb_each(coalesce(p_decisions, '{}'::jsonb)) d loop
    if not exists (select 1 from tx_map where old_id::text = r.id_text) then raise exception 'TAXONOMY_DECISION_UNKNOWN: %', r.id_text; end if;
    if exists (select 1 from tx_map where old_id::text = r.id_text and action = 'kept') then raise exception 'TAXONOMY_DECISION_INVALID: %', r.id_text; end if;
    if jsonb_typeof(r.value) = 'null' then
      update tx_map set action = 'drop' where old_id::text = r.id_text;
    elsif jsonb_typeof(r.value) = 'string' and exists (select 1 from tx_items where key = lower(btrim(r.value #>> '{}'))) then
      update tx_map set action = 'reassign', target_key = lower(btrim(r.value #>> '{}')) where old_id::text = r.id_text;
    else
      raise exception 'TAXONOMY_DECISION_TARGET: %', r.value #>> '{}';
    end if;
  end loop;
  select m.old_name into v_name from tx_map m join public.skill_usage() u on u.skill_id = m.old_id where m.action is null and u.used limit 1;
  if v_name is not null then raise exception 'TAXONOMY_DECISION_MISSING: %', v_name; end if;
  update tx_map set action = 'drop' where action is null;

  -- Categorías y subcategorías: si un nombre aparece escrito de varias formas, vale la primera del archivo.
  update tx_items i set category = f.category
    from (select distinct on (lower(category)) category from tx_items order by lower(category), ord) f
   where lower(i.category) = lower(f.category);
  update tx_items i set subcategory = f.subcategory
    from (select distinct on (lower(category), lower(subcategory)) category, subcategory from tx_items order by lower(category), lower(subcategory), ord) f
   where lower(i.category) = lower(f.category) and lower(i.subcategory) = lower(f.subcategory);
  for r in select distinct category, subcategory from tx_items loop
    update tx_items set subcategory_id = public.skill_subcategory_id(r.category, r.subcategory) where category = r.category and subcategory = r.subcategory;
  end loop;

  update public.skills s set name = i.skill, subcategory_id = i.subcategory_id,
         description = case when i.description <> '' then i.description else s.description end
    from tx_map m join tx_items i on i.key = m.old_key
   where m.action = 'kept' and s.id = m.old_id
     and (s.name <> i.skill or s.subcategory_id <> i.subcategory_id or (i.description <> '' and s.description <> i.description));
  insert into public.skills (name, description, subcategory_id)
    select i.skill, i.description, i.subcategory_id from tx_items i where not exists (select 1 from tx_map m where m.old_key = i.key) order by i.ord;
  get diagnostics n_created = row_count;
  update tx_map m set new_id = s.id from public.skills s where m.action = 'reassign' and lower(btrim(s.name)) = m.target_key;

  select count(*) filter (where action = 'kept'), count(*) filter (where action = 'reassign'), count(*) filter (where action = 'drop')
    into n_kept, n_reassigned, n_dropped from tx_map;
  select coalesce(array_agg(old_id), '{}'), coalesce(array_agg(new_id), '{}') into v_from, v_to from tx_map where action in ('reassign', 'drop');
  select coalesce(array_agg(old_id), '{}') into v_drop from tx_map where action = 'drop';

  if cardinality(v_from) > 0 then
    insert into public.course_skills (course_id, skill_id)
      select distinct cs.course_id, m.new_id from public.course_skills cs join tx_map m on m.old_id = cs.skill_id and m.action = 'reassign'
    on conflict (course_id, skill_id) do nothing;
    delete from public.course_skills where skill_id = any(v_from);

    -- Preguntas de bancos y de exámenes. Un examen que pierde preguntas se recalifica; sin ninguna, se borra.
    update public.diagnostic_bank_questions q set skill_id = m.new_id from tx_map m where m.action = 'reassign' and q.skill_id = m.old_id;
    update public.diagnostic_exam_questions q set skill_id = m.new_id from tx_map m where m.action = 'reassign' and q.skill_id = m.old_id;
    select coalesce(array_agg(distinct exam_id), '{}') into v_exam_ids from public.diagnostic_exam_questions where skill_id = any(v_drop);
    delete from public.diagnostic_exam_questions where skill_id = any(v_drop);
    delete from public.diagnostic_bank_questions where skill_id = any(v_drop);
    update public.diagnostic_exams e set correct_count = q.correct, total_count = q.total
      from (select exam_id, count(*)::integer as total, (count(*) filter (where is_correct))::integer as correct
              from public.diagnostic_exam_questions where exam_id = any(v_exam_ids) group by exam_id) q
     where e.id = q.exam_id and e.total_count is not null;
    get diagnostics n_exams_rescored = row_count;
    delete from public.diagnostic_exams e where e.id = any(v_exam_ids) and not exists (select 1 from public.diagnostic_exam_questions q where q.exam_id = e.id);
    get diagnostics n_exams_deleted = row_count;

    -- Necesidades: si ya hay una abierta igual con la habilidad nueva, se juntan.
    for r in select old_id, new_id from tx_map where action = 'reassign' order by old_id loop
      delete from public.learning_content_needs n
       where n.skill_id = r.old_id and n.status = 'open'
         and exists (select 1 from public.learning_content_needs o where o.status = 'open' and o.skill_id = r.new_id
                       and o.company_id = n.company_id and o.user_id is not distinct from n.user_id and o.source = n.source);
      get diagnostics v_count = row_count;
      n_needs_merged := n_needs_merged + v_count;
      update public.learning_content_needs set skill_id = r.new_id where skill_id = r.old_id;
    end loop;
    delete from public.learning_content_needs where skill_id = any(v_drop);
    get diagnostics n_needs_deleted = row_count;

    -- Arreglos de ids. Un banco o un cargo que se queda sin habilidades se borra: se vuelve a generar con la taxonomía nueva.
    select coalesce(array_agg(id), '{}') into v_touched from public.diagnostic_banks where skill_ids && v_from;
    update public.diagnostic_banks set skill_ids = public.remap_skill_ids(skill_ids, v_from, v_to) where id = any(v_touched);
    delete from public.diagnostic_banks where id = any(v_touched) and cardinality(skill_ids) = 0;
    get diagnostics n_banks_deleted = row_count;
    select coalesce(array_agg(id), '{}') into v_touched from public.job_title_skills where skill_ids && v_from;
    update public.job_title_skills set skill_ids = public.remap_skill_ids(skill_ids, v_from, v_to) where id = any(v_touched);
    delete from public.job_title_skills where id = any(v_touched) and cardinality(skill_ids) = 0;
    get diagnostics n_job_titles_cleared = row_count;
    update public.learning_goals set interested_skill_ids = public.remap_skill_ids(interested_skill_ids, v_from, v_to) where interested_skill_ids && v_from;
    perform public.remap_generation_runs(v_from, v_to);
  end if;

  delete from public.skills where id = any(v_from);
  n_groups_removed := public.drop_empty_skill_groups();

  -- Las necesidades que ahora apuntan a una habilidad con curso publicado se resuelven como siempre.
  for r in select distinct cs.course_id from public.course_skills cs join public.courses c on c.id = cs.course_id
            where c.status = 'published' and cs.skill_id in (select new_id from tx_map where action = 'reassign') loop
    n_fulfilled := n_fulfilled + public.fulfill_learning_content_needs(r.course_id);
  end loop;

  return jsonb_build_object('kept', n_kept, 'created', n_created, 'reassigned', n_reassigned, 'dropped', n_dropped,
    'exams_rescored', n_exams_rescored, 'exams_deleted', n_exams_deleted, 'needs_merged', n_needs_merged,
    'needs_deleted', n_needs_deleted, 'needs_fulfilled', n_fulfilled, 'banks_deleted', n_banks_deleted,
    'job_titles_cleared', n_job_titles_cleared, 'groups_removed', n_groups_removed);
end;
$$;
