-- Guardar, borrar y compartir cursos. Cada función hace todo su trabajo en una transacción: un error no deja nada
-- a medias. Las llama el backend (que ya validó la sesión); las reglas de permiso se repiten aquí a propósito.

-- Reemplaza las pruebas del curso con las de sus bloques `quiz` ({type:'quiz', title, data:{questions:[...]}}).
create function public.replace_course_quizzes(p_course_id uuid, p_blocks jsonb)
returns integer language plpgsql set search_path = public as $$
declare block jsonb; question jsonb; quiz_order integer := 0; question_order integer; v_quiz_id uuid;
begin
  perform 1 from public.courses where id = p_course_id for update;
  if not found then raise exception 'COURSE_NOT_FOUND'; end if;
  delete from public.course_quizzes where course_id = p_course_id; -- sus preguntas caen en cascada
  for block in select value from jsonb_array_elements(coalesce(p_blocks, '[]'::jsonb)) where value->>'type' = 'quiz' loop
    insert into public.course_quizzes (course_id, title, order_index)
      values (p_course_id, coalesce(nullif(btrim(block->>'title'), ''), 'Evaluación'), quiz_order)
      returning id into v_quiz_id;
    question_order := 0;
    for question in select value from jsonb_array_elements(coalesce(block->'data'->'questions', '[]'::jsonb)) loop
      insert into public.course_quiz_questions (quiz_id, question, options, correct_index, order_index)
        values (v_quiz_id, coalesce(nullif(btrim(question->>'question'), ''), 'Sin pregunta'), coalesce(question->'options', '[]'::jsonb),
                coalesce((question->>'correctIndex')::integer, 0), question_order);
      question_order := question_order + 1;
    end loop;
    quiz_order := quiz_order + 1;
  end loop;
  return quiz_order;
end;
$$;

/*
 * Crea o edita un curso con sus competencias (skill_ids, de 1 a 3), sus empresas destino (audience_company_ids) y sus
 * pruebas. `creation_key` hace idempotente la creación: si el navegador reintenta, devuelve el mismo curso.
 */
create function public.save_managed_course(p_course_id uuid, p_actor_id uuid, p_actor_role text, p_owner_company_id uuid, p_input jsonb)
returns public.courses language plpgsql set search_path = public as $$
declare
  result public.courses;
  previous public.courses;
  v_status text := coalesce(p_input->>'status', 'draft');
  v_visibility text := coalesce(p_input->>'visibility', 'public');
  v_skills uuid[] := array(select distinct value::uuid from jsonb_array_elements_text(coalesce(p_input->'skill_ids', '[]'::jsonb)) items(value));
  v_audience uuid[] := array(select distinct value::uuid from jsonb_array_elements_text(coalesce(p_input->'audience_company_ids', '[]'::jsonb)) items(value));
begin
  if p_actor_id is null or coalesce(p_actor_role, '') not in ('Developer', 'Admin') then raise exception 'COURSE_FORBIDDEN'; end if;
  if p_course_id is null and p_input->>'creation_key' is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_input->>'creation_key', 0));
    select * into result from public.courses where creation_key = (p_input->>'creation_key')::uuid;
    if found then
      if result.created_by is distinct from p_actor_id then raise exception 'COURSE_FORBIDDEN'; end if;
      return result;
    end if;
  end if;
  if p_course_id is not null then
    select * into previous from public.courses where id = p_course_id for update;
    if not found then raise exception 'COURSE_NOT_FOUND'; end if;
    perform public.assert_course_manageable(previous, p_actor_id, p_actor_role, p_owner_company_id);
    if p_actor_role <> 'Developer' and v_status = 'draft' and previous.created_by is distinct from p_actor_id then raise exception 'COURSE_FORBIDDEN'; end if;
  end if;

  if cardinality(v_skills) not between 1 and 3 or (select count(*) from public.skills where id = any(v_skills)) <> cardinality(v_skills) then
    raise exception 'INVALID_COMPETENCIES';
  end if;
  if v_visibility = 'global' then v_audience := '{}'; end if;
  if v_visibility = 'global' and p_actor_role <> 'Developer' then raise exception 'COURSE_FORBIDDEN'; end if;
  if p_actor_role = 'Admin' and (p_owner_company_id is null or exists (select 1 from unnest(v_audience) company_id where company_id <> p_owner_company_id)) then
    raise exception 'COURSE_FORBIDDEN';
  end if;
  if v_status = 'published' and v_visibility = 'public' and p_owner_company_id is null and cardinality(v_audience) = 0 then raise exception 'AUDIENCE_REQUIRED'; end if;
  if (select count(*) from public.companies where id = any(v_audience)) <> cardinality(v_audience) then raise exception 'INVALID_AUDIENCE'; end if;

  if p_course_id is null then
    insert into public.courses (creation_key, title, description, status, content_blocks, duration_hours, thumbnail_url, created_by,
      owner_company_id, visibility, published_at, due_days, mandatory, unlisted)
    values ((p_input->>'creation_key')::uuid, p_input->>'title', p_input->>'description', v_status, coalesce(p_input->'content_blocks', '[]'::jsonb),
      (p_input->>'duration_hours')::numeric, p_input->>'thumbnail_url', p_actor_id, p_owner_company_id, v_visibility,
      case when v_status = 'published' then now() end, nullif(p_input->>'due_days', '')::integer,
      coalesce((p_input->>'mandatory')::boolean, false), coalesce((p_input->>'unlisted')::boolean, false))
    returning * into result;
  else
    update public.courses set title = p_input->>'title', description = p_input->>'description', status = v_status,
      content_blocks = coalesce(p_input->'content_blocks', '[]'::jsonb), duration_hours = (p_input->>'duration_hours')::numeric,
      thumbnail_url = p_input->>'thumbnail_url', visibility = v_visibility, due_days = nullif(p_input->>'due_days', '')::integer,
      mandatory = coalesce((p_input->>'mandatory')::boolean, false), unlisted = coalesce((p_input->>'unlisted')::boolean, false),
      published_at = case when v_status = 'published' then coalesce(published_at, now()) else published_at end
    where id = p_course_id returning * into result;
  end if;

  delete from public.course_audiences where course_id = result.id;
  insert into public.course_audiences (course_id, company_id) select result.id, company_id from unnest(v_audience) company_id;
  delete from public.course_skills where course_id = result.id;
  insert into public.course_skills (course_id, skill_id) select result.id, skill_id from unnest(v_skills) skill_id;
  if p_course_id is null or previous.content_blocks is distinct from result.content_blocks then
    perform public.replace_course_quizzes(result.id, result.content_blocks);
  end if;
  return result;
end;
$$;

/*
 * Borra el curso y todo lo suyo (pruebas, competencias, accesos, destinatarios, revisiones e inscripciones caen en
 * cascada). Las necesidades que ese curso había resuelto se reabren y se intentan cubrir con otro curso publicado.
 * No revisa roles: lo hacen delete_managed_course y el backend. El alcance opcional (proveedor y estados de revisión)
 * se comprueba al bloquear la fila.
 */
create function public.delete_course_cascade(p_course_id uuid, p_provider_id uuid default null, p_review_states text[] default null)
returns jsonb language plpgsql set search_path = public as $$
declare v_skills uuid[]; removed_enrollments integer; reopened integer; other_course uuid;
begin
  perform 1 from public.courses
   where id = p_course_id and (p_provider_id is null or provider_id = p_provider_id)
     and (p_review_states is null or review_status = any(p_review_states))
   for update;
  if not found then raise exception 'COURSE_NOT_FOUND'; end if;
  select coalesce(array_agg(skill_id), '{}') into v_skills from public.course_skills where course_id = p_course_id;
  select count(*) into removed_enrollments from public.learning_enrollments where course_id = p_course_id;

  -- Solo una necesidad abierta por empresa, persona, competencia y origen: se reabre la más reciente de cada grupo.
  update public.learning_content_needs need
     set status = 'open', fulfilled_by_course_id = null, fulfilled_at = null
   where need.id in (
     select distinct on (n.company_id, n.user_id, n.skill_id, n.source) n.id
       from public.learning_content_needs n
      where n.fulfilled_by_course_id = p_course_id and n.status = 'fulfilled'
        and not exists (
          select 1 from public.learning_content_needs o
           where o.status = 'open' and o.company_id = n.company_id and o.skill_id = n.skill_id and o.source = n.source
             and o.user_id is not distinct from n.user_id)
      order by n.company_id, n.user_id, n.skill_id, n.source, n.created_at desc);
  get diagnostics reopened = row_count;

  delete from public.courses where id = p_course_id;

  if reopened > 0 then
    for other_course in
      select distinct c.id from public.courses c join public.course_skills cs on cs.course_id = c.id
       where c.status = 'published' and cs.skill_id = any(v_skills)
    loop
      perform public.fulfill_learning_content_needs(other_course);
    end loop;
  end if;
  return jsonb_build_object('enrollments', removed_enrollments, 'reopened_needs', reopened);
end;
$$;

create function public.delete_managed_course(p_course_id uuid, p_actor_id uuid, p_actor_role text, p_company_id uuid)
returns void language plpgsql set search_path = public as $$
declare existing public.courses;
begin
  select * into existing from public.courses where id = p_course_id for update;
  if not found then raise exception 'COURSE_NOT_FOUND'; end if;
  perform public.assert_course_manageable(existing, p_actor_id, p_actor_role, p_company_id);
  perform public.delete_course_cascade(p_course_id);
end;
$$;

-- Reemplaza las personas y grupos de una empresa que reciben un curso a su alcance. Todo debe ser de esa empresa.
create function public.set_course_recipients(p_course_id uuid, p_company_id uuid, p_user_ids uuid[], p_group_ids uuid[])
returns void language plpgsql set search_path = public as $$
declare
  v_course public.courses;
  v_users uuid[] := array(select distinct id from unnest(coalesce(p_user_ids, '{}'::uuid[])) items(id));
  v_groups uuid[] := array(select distinct id from unnest(coalesce(p_group_ids, '{}'::uuid[])) items(id));
begin
  select * into v_course from public.courses where id = p_course_id;
  if not found or not public.course_reaches_company(v_course, p_company_id) then raise exception 'RECIPIENTS_FORBIDDEN'; end if;
  if cardinality(v_users) > 1000 or cardinality(v_groups) > 200 then raise exception 'RECIPIENTS_INVALID'; end if;
  if (select count(*) from public.users where id = any(v_users) and company_id = p_company_id and status = 'active') <> cardinality(v_users)
     or (select count(*) from public.company_groups where id = any(v_groups) and company_id = p_company_id) <> cardinality(v_groups) then
    raise exception 'RECIPIENTS_INVALID';
  end if;
  delete from public.course_recipients where course_id = p_course_id and company_id = p_company_id;
  insert into public.course_recipients (course_id, company_id, user_id) select p_course_id, p_company_id, id from unnest(v_users) items(id);
  insert into public.course_recipients (course_id, company_id, group_id) select p_course_id, p_company_id, id from unnest(v_groups) items(id);
end;
$$;

-- Cómo llega a la empresa un curso que no es suyo: modo, destinatarios y asignación inmediata, todo junto.
-- Pasar a sugerencia no quita lo ya asignado.
create function public.set_company_course_access(p_course_id uuid, p_company_id uuid, p_actor_id uuid, p_mode text, p_user_ids uuid[], p_group_ids uuid[])
returns integer language plpgsql set search_path = public as $$
declare v_course public.courses;
begin
  if p_mode not in ('suggested', 'mandatory', 'unlisted') then raise exception 'ACCESS_INVALID'; end if;
  select * into v_course from public.courses where id = p_course_id for share;
  if not found or not public.course_visible_to_company(v_course, p_company_id) then raise exception 'COURSE_NOT_FOUND'; end if;
  if v_course.owner_company_id = p_company_id then raise exception 'ACCESS_OWN_COURSE'; end if;
  if p_mode = 'unlisted' and coalesce(cardinality(p_user_ids), 0) + coalesce(cardinality(p_group_ids), 0) = 0 then raise exception 'RECIPIENTS_REQUIRED'; end if;
  perform public.set_course_recipients(p_course_id, p_company_id,
    case when p_mode = 'unlisted' then p_user_ids else '{}'::uuid[] end,
    case when p_mode = 'unlisted' then p_group_ids else '{}'::uuid[] end);
  insert into public.course_company_access (company_id, course_id, mode, updated_by) values (p_company_id, p_course_id, p_mode, p_actor_id)
    on conflict (company_id, course_id) do update set mode = excluded.mode, updated_by = excluded.updated_by;
  return public.assign_course_to_company(p_course_id, p_company_id);
end;
$$;

-- Ticket de soporte para pedir más cupo de cursos propios. La llave evita duplicarlo si se repite el envío.
create function public.request_course_quota(p_request_key uuid, p_actor_id uuid, p_company_id uuid, p_message text)
returns uuid language plpgsql set search_path = public as $$
declare v_ticket uuid; v_owner uuid; maximum integer; used integer;
begin
  if p_request_key is null or p_actor_id is null or p_company_id is null or length(btrim(coalesce(p_message, ''))) not between 10 and 1500 then
    raise exception 'INVALID_QUOTA_REQUEST';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_key::text, 0));
  select id, user_id into v_ticket, v_owner from public.support_tickets where course_quota_request_key = p_request_key;
  if found then
    if v_owner is distinct from p_actor_id then raise exception 'COURSE_FORBIDDEN'; end if;
    return v_ticket;
  end if;
  select course_creation_limit into maximum from public.companies where id = p_company_id;
  if not found then raise exception 'COMPANY_NOT_FOUND'; end if;
  select count(*) into used from public.courses where owner_company_id = p_company_id;
  insert into public.support_tickets (user_id, company_id, title, description, course_quota_request_key)
    values (p_actor_id, p_company_id, 'Ampliación del cupo de cursos',
            format('Cursos propios: %s/%s.%s%s', used, maximum, E'\n\n', btrim(p_message)), p_request_key)
    returning id into v_ticket;
  return v_ticket;
end;
$$;
