-- Taxonomía de habilidades: reemplazarla, editar y borrar habilidades sin dejar referencias sueltas.
-- Las funciones de escritura bloquean `skills` (modo exclusive): mientras corren nadie crea referencias nuevas.

-- Cuánto usa cada habilidad. `used` decide si se puede borrar sin reasignarla.
create function public.skill_usage()
returns table(skill_id uuid, name text, courses integer, bank_questions integer, banks integer, exam_questions integer,
  exams integer, people integer, needs integer, open_needs integer, job_titles integer, goals integer, used boolean)
language sql stable set search_path = public as $$
  with base as (
    select s.id, s.name,
      (select count(*) from public.course_skills cs where cs.skill_id = s.id)::integer as courses,
      (select count(*) from public.diagnostic_bank_questions q where q.skill_id = s.id)::integer as bank_questions,
      (select count(*) from public.diagnostic_banks b where s.id = any(b.skill_ids))::integer as banks,
      (select count(*) from public.diagnostic_exam_questions q where q.skill_id = s.id)::integer as exam_questions,
      (select count(distinct q.exam_id) from public.diagnostic_exam_questions q where q.skill_id = s.id)::integer as exams,
      (select count(distinct e.user_id) from public.diagnostic_exam_questions q join public.diagnostic_exams e on e.id = q.exam_id
        where q.skill_id = s.id)::integer as people,
      (select count(*) from public.learning_content_needs n where n.skill_id = s.id)::integer as needs,
      (select count(*) from public.learning_content_needs n where n.skill_id = s.id and n.status = 'open')::integer as open_needs,
      (select count(*) from public.job_title_skills j where s.id = any(j.skill_ids))::integer as job_titles,
      (select count(*) from public.learning_goals g where s.id = any(g.interested_skill_ids))::integer as goals
    from public.skills s
  )
  select base.*, (courses + bank_questions + banks + exam_questions + needs + job_titles + goals) > 0 from base;
$$;

-- Cambia en `p_ids` cada id de `p_from` por el de la misma posición en `p_to` (null = se quita), conserva el orden y
-- no repite ids. Un arreglo null sigue siendo null.
create function public.remap_skill_ids(p_ids uuid[], p_from uuid[], p_to uuid[])
returns uuid[] language sql immutable set search_path = public as $$
  select case when p_ids is null then null else (
    select coalesce(array_agg(y.id order by y.ord), '{}')
      from (select distinct on (x.mapped) x.mapped as id, x.ord
              from (select case when array_position(p_from, e.id) is null then e.id else p_to[array_position(p_from, e.id)] end as mapped, e.ord
                      from unnest(p_ids) with ordinality e(id, ord)) x
             where x.mapped is not null
             order by x.mapped, x.ord) y)
  end;
$$;

-- Igual para las claves de un objeto (motivos de rechazo de la generación, por id de habilidad). Si dos claves
-- terminan en la misma habilidad, se juntan sus textos.
create function public.remap_skill_keys(p_object jsonb, p_from uuid[], p_to uuid[])
returns jsonb language sql immutable set search_path = public as $$
  select case when p_object is null or jsonb_typeof(p_object) <> 'object' then p_object else (
    select coalesce(jsonb_object_agg(z.k, z.v), '{}'::jsonb)
      from (select y.k, case when count(*) = 1 then (array_agg(y.v))[1] else to_jsonb(string_agg(y.v #>> '{}', ' / ')) end as v
              from (select case when array_position(p_from::text[], kv.key) is null then kv.key
                                else (p_to[array_position(p_from::text[], kv.key)])::text end as k, kv.value as v
                      from jsonb_each(p_object) kv) y
             where y.k is not null
             group by y.k) z)
  end;
$$;

-- Quita la bitácora de generación que apunte a habilidades que salen (no cuenta como uso).
create function public.remap_generation_runs(p_from uuid[], p_to uuid[])
returns void language sql set search_path = public as $$
  update public.diagnostic_generation_runs
     set skills_requested = public.remap_skill_ids(skills_requested, p_from, p_to),
         skills_accepted = public.remap_skill_ids(skills_accepted, p_from, p_to),
         reject_reasons = public.remap_skill_keys(reject_reasons, p_from, p_to)
   where skills_requested && p_from or skills_accepted && p_from
      or (jsonb_typeof(reject_reasons) = 'object' and reject_reasons ?| (p_from::text[]));
$$;

-- Quita las subcategorías sin habilidades y las categorías sin subcategorías. Devuelve cuántas quitó.
create function public.drop_empty_skill_groups()
returns integer language plpgsql set search_path = public as $$
declare removed integer; removed_categories integer;
begin
  delete from public.skill_subcategories sc where not exists (select 1 from public.skills s where s.subcategory_id = sc.id);
  get diagnostics removed = row_count;
  delete from public.skill_categories c where not exists (select 1 from public.skill_subcategories sc where sc.category_id = c.id);
  get diagnostics removed_categories = row_count;
  return removed + removed_categories;
end;
$$;

-- Busca (sin importar mayúsculas) o crea la categoría y la subcategoría; deja el nombre como se escribió.
create function public.skill_subcategory_id(p_category text, p_subcategory text)
returns uuid language plpgsql set search_path = public as $$
declare v_category uuid; v_subcategory uuid;
begin
  if coalesce(btrim(p_category), '') = '' or coalesce(btrim(p_subcategory), '') = '' then raise exception 'TAXONOMY_INVALID_ROW'; end if;
  select c.id into v_category from public.skill_categories c where lower(btrim(c.name)) = lower(btrim(p_category));
  if v_category is null then
    insert into public.skill_categories (name) values (btrim(p_category)) returning id into v_category;
  else
    update public.skill_categories c set name = btrim(p_category) where c.id = v_category and c.name <> btrim(p_category);
  end if;
  select sc.id into v_subcategory from public.skill_subcategories sc
   where sc.category_id = v_category and lower(btrim(sc.name)) = lower(btrim(p_subcategory));
  if v_subcategory is null then
    insert into public.skill_subcategories (category_id, name) values (v_category, btrim(p_subcategory)) returning id into v_subcategory;
  else
    update public.skill_subcategories sc set name = btrim(p_subcategory) where sc.id = v_subcategory and sc.name <> btrim(p_subcategory);
  end if;
  return v_subcategory;
end;
$$;

-- No se toca la taxonomía mientras la IA genera exámenes: el trabajo en curso usaría habilidades que cambian.
create function public.assert_skill_generation_idle()
returns void language plpgsql set search_path = public as $$
begin
  if exists (select 1 from public.diagnostic_generation_jobs where status in ('queued', 'running', 'waiting_quota', 'retrying', 'held')) then
    raise exception 'TAXONOMY_GENERATION_ACTIVE';
  end if;
end;
$$;

-- Borra habilidades que nadie usa. Si alguna se usa, no borra ninguna (SKILL_IN_USE con su nombre).
create function public.delete_skills(p_ids uuid[])
returns integer language plpgsql set search_path = public as $$
declare v_name text; deleted integer;
begin
  lock table public.skills in exclusive mode;
  if p_ids is null or cardinality(p_ids) = 0 then return 0; end if;
  if (select count(*) from public.skills where id = any(p_ids)) <> (select count(distinct id) from unnest(p_ids) id) then raise exception 'SKILL_NOT_FOUND'; end if;
  select u.name into v_name from public.skill_usage() u where u.skill_id = any(p_ids) and u.used order by u.name limit 1;
  if v_name is not null then raise exception 'SKILL_IN_USE: %', v_name; end if;
  perform public.remap_generation_runs(p_ids, array_fill(null::uuid, array[cardinality(p_ids)]));
  delete from public.skills where id = any(p_ids);
  get diagnostics deleted = row_count;
  perform public.drop_empty_skill_groups();
  return deleted;
end;
$$;

-- Edita una habilidad (conserva su id y todo lo suyo).
create function public.update_skill(p_id uuid, p_name text, p_description text, p_category text, p_subcategory text)
returns uuid language plpgsql set search_path = public as $$
begin
  lock table public.skills in exclusive mode;
  if not exists (select 1 from public.skills where id = p_id) then raise exception 'SKILL_NOT_FOUND'; end if;
  if coalesce(btrim(p_name), '') = '' then raise exception 'TAXONOMY_INVALID_ROW'; end if;
  update public.skills set name = btrim(p_name), description = coalesce(btrim(p_description), ''),
         subcategory_id = public.skill_subcategory_id(p_category, p_subcategory)
   where id = p_id;
  perform public.drop_empty_skill_groups();
  return p_id;
end;
$$;
