-- Inscripciones y asignaciones de cursos, necesidades de contenido, avance, intentos de prueba y metas personales.
-- Toda asignación es idempotente: no toca cursos completados; una inscripción propia en curso pasa a asignada.

-- Asigna un curso a las personas de una empresa según su modo: obligatorio, a todas las que se capacitan; no listado,
-- a las personas y grupos elegidos. Con p_user_id, solo a esa persona. Devuelve cuántas asignó.
create function public.assign_course_to_company(p_course_id uuid, p_company_id uuid, p_user_id uuid default null)
returns integer language plpgsql set search_path = public as $$
declare v_course public.courses; v_mode text; v_assigned integer;
begin
  select * into v_course from public.courses where id = p_course_id for share;
  if not found or not public.course_visible_to_company(v_course, p_company_id) then return 0; end if;
  v_mode := public.course_access_mode(v_course, p_company_id);
  if v_mode not in ('mandatory', 'unlisted') then return 0; end if;
  with recipients as (
    select person.id as user_id from public.users person
     where person.company_id = p_company_id
       and (p_user_id is null or person.id = p_user_id)
       and public.receives_training(person.id, p_company_id)
       and (v_mode = 'mandatory' or public.is_course_recipient(v_course.id, p_company_id, person.id))
  ), saved as (
    insert into public.learning_enrollments (user_id, company_id, course_id, origin, assigned_at, due_at, assignment_reason)
    select recipient.user_id, p_company_id, v_course.id, 'company', now(),
      now() + make_interval(days => v_course.due_days), jsonb_build_object('source', 'course', 'mode', v_mode)
    from recipients recipient
    on conflict (user_id, company_id, course_id) do update set
      origin = 'company', assigned_at = excluded.assigned_at, due_at = excluded.due_at, assignment_reason = excluded.assignment_reason
    where learning_enrollments.status = 'in_progress' and learning_enrollments.origin in ('self', 'assistant')
    returning id
  ) select count(*) into v_assigned from saved;
  return v_assigned;
end;
$$;

-- Curso propio de una empresa: se asigna según su modo al guardarlo.
create function public.assign_mandatory_course(p_course_id uuid, p_user_id uuid default null)
returns integer language plpgsql set search_path = public as $$
declare v_owner uuid;
begin
  select owner_company_id into v_owner from public.courses where id = p_course_id;
  if v_owner is null then return 0; end if;
  return public.assign_course_to_company(p_course_id, v_owner, p_user_id);
end;
$$;

-- Para quien entra después a la empresa o a un grupo: se le asignan los cursos que le faltan.
create function public.sync_mandatory_courses(p_user_id uuid, p_company_id uuid)
returns integer language plpgsql set search_path = public as $$
declare v_course_id uuid; v_total integer := 0;
begin
  for v_course_id in
    select course.id from public.courses course
     where public.course_visible_to_company(course, p_company_id)
       and public.course_access_mode(course, p_company_id) in ('mandatory', 'unlisted')
       and not exists (
         select 1 from public.learning_enrollments enrollment
          where enrollment.course_id = course.id and enrollment.user_id = p_user_id and enrollment.company_id = p_company_id
            and (enrollment.status = 'completed' or enrollment.origin in ('company', 'diagnostic')))
  loop
    v_total := v_total + public.assign_course_to_company(v_course_id, p_company_id, p_user_id);
  end loop;
  return v_total;
end;
$$;

-- El admin asigna un curso a personas concretas con una fecha límite. Responde, por persona: assigned, upgraded
-- (tenía el curso por su cuenta), already_assigned (ya era obligatorio: solo se adelanta la fecha si la nueva es
-- más cercana), already_completed o not_eligible (no se capacita en la empresa).
create function public.assign_course_to_users(p_company_id uuid, p_course_id uuid, p_user_ids uuid[], p_due_at timestamptz, p_assigned_by uuid default null)
returns table(user_id uuid, outcome text) language plpgsql set search_path = public as $$
declare
  selected public.courses;
  target uuid;
  existing public.learning_enrollments;
  reason jsonb := jsonb_build_object('source', 'company', 'assigned_by', p_assigned_by);
begin
  if p_company_id is null or p_course_id is null or coalesce(cardinality(p_user_ids), 0) = 0 then raise exception 'INVALID_ASSIGNMENT'; end if;
  if p_due_at is null then raise exception 'MANDATORY_DUE_DATE_REQUIRED'; end if;
  select * into selected from public.courses where id = p_course_id for share;
  if not found or not public.course_visible_to_company(selected, p_company_id) then raise exception 'COURSE_NOT_FOUND'; end if;

  for target in select distinct unnest(p_user_ids) loop
    user_id := target;
    if not public.receives_training(target, p_company_id) then
      outcome := 'not_eligible'; return next; continue;
    end if;
    select * into existing from public.learning_enrollments e
     where e.user_id = target and e.company_id = p_company_id and e.course_id = p_course_id for update;
    if not found then
      insert into public.learning_enrollments (user_id, company_id, course_id, origin, assigned_at, due_at, assignment_reason)
        values (target, p_company_id, p_course_id, 'company', now(), p_due_at, reason);
      outcome := 'assigned';
    elsif existing.status = 'completed' then
      outcome := 'already_completed';
    elsif existing.origin in ('self', 'assistant') then
      update public.learning_enrollments set origin = 'company', assigned_at = now(), due_at = p_due_at, assignment_reason = reason where id = existing.id;
      outcome := 'upgraded';
    else
      update public.learning_enrollments set due_at = least(coalesce(existing.due_at, p_due_at), p_due_at) where id = existing.id;
      outcome := 'already_assigned';
    end if;
    return next;
  end loop;
end;
$$;

-- Inscribirse por cuenta propia. Un curso no listado para la empresa solo lo abre quien ya lo tiene asignado.
create function public.enroll_in_available_course(p_user_id uuid, p_company_id uuid, p_course_id uuid)
returns public.learning_enrollments language plpgsql set search_path = public as $$
declare selected public.courses; result public.learning_enrollments;
begin
  if not exists (select 1 from public.users where id = p_user_id and company_id = p_company_id) then raise exception 'LEARNING_CONTEXT_FORBIDDEN'; end if;
  select * into selected from public.courses where id = p_course_id for share;
  if not found or not public.course_visible_to_company(selected, p_company_id) then raise exception 'COURSE_NOT_FOUND'; end if;
  select * into result from public.learning_enrollments where user_id = p_user_id and company_id = p_company_id and course_id = p_course_id;
  if found then return result; end if;
  if public.course_access_mode(selected, p_company_id) = 'unlisted' then raise exception 'COURSE_NOT_FOUND'; end if;
  insert into public.learning_enrollments (user_id, company_id, course_id) values (p_user_id, p_company_id, p_course_id)
    on conflict (user_id, company_id, course_id) do nothing returning * into result;
  if result.id is null then
    select * into result from public.learning_enrollments where user_id = p_user_id and company_id = p_company_id and course_id = p_course_id;
  end if;
  return result;
end;
$$;

-- Registra (o actualiza) una necesidad abierta: una persona o empresa necesita una competencia sin curso todavía.
create function public.register_learning_content_need(p_company_id uuid, p_user_id uuid, p_skill_id uuid, p_source text, p_reason text, p_due_at timestamptz default null)
returns public.learning_content_needs language plpgsql set search_path = public as $$
declare result public.learning_content_needs;
begin
  if p_company_id is null or p_skill_id is null or p_source not in ('diagnostic', 'company', 'assistant') then raise exception 'INVALID_CONTENT_NEED'; end if;
  if p_user_id is not null and not exists (select 1 from public.users where id = p_user_id and company_id = p_company_id) then
    raise exception 'CONTENT_NEED_FORBIDDEN';
  end if;
  insert into public.learning_content_needs (company_id, user_id, skill_id, source, reason, due_at)
    values (p_company_id, p_user_id, p_skill_id, p_source, left(coalesce(p_reason, ''), 1500), p_due_at)
  on conflict (company_id, (coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid)), skill_id, source) where status = 'open'
    do update set reason = excluded.reason, due_at = coalesce(excluded.due_at, learning_content_needs.due_at)
  returning * into result;
  return result;
end;
$$;

-- Al publicarse un curso, cubre las necesidades abiertas de sus competencias en las empresas que lo ven: asigna el
-- curso a cada persona (con su plazo, salvo las del asistente) y marca la necesidad como resuelta.
create function public.fulfill_learning_content_needs(p_course_id uuid)
returns integer language plpgsql set search_path = public as $$
declare selected public.courses; affected integer := 0;
begin
  select * into selected from public.courses where id = p_course_id for share;
  if not found or selected.status <> 'published' then return 0; end if;

  with matching as (
    select n.* from public.learning_content_needs n
     where n.status = 'open'
       and exists (select 1 from public.course_skills cs where cs.course_id = selected.id and cs.skill_id = n.skill_id)
       and public.course_visible_to_company(selected, n.company_id)
       and (public.course_access_mode(selected, n.company_id) <> 'unlisted' or exists (
             select 1 from public.learning_enrollments e where e.course_id = selected.id and e.user_id = n.user_id and e.company_id = n.company_id))
  ), enrolled as (
    insert into public.learning_enrollments (user_id, company_id, course_id, origin, assigned_at, due_at, assignment_reason)
      select m.user_id, m.company_id, selected.id, m.source, now(),
        case when m.source <> 'assistant' then now() + make_interval(days => selected.due_days) end,
        jsonb_build_object('need_id', m.id, 'skill_id', m.skill_id, 'source', m.source)
      from matching m where m.user_id is not null
    on conflict (user_id, company_id, course_id) do update set
      origin = case when learning_enrollments.origin = 'self' then excluded.origin else learning_enrollments.origin end,
      assigned_at = coalesce(learning_enrollments.assigned_at, excluded.assigned_at),
      due_at = least(learning_enrollments.due_at, excluded.due_at),
      assignment_reason = case when learning_enrollments.origin = 'self' then excluded.assignment_reason else learning_enrollments.assignment_reason end
    returning id
  ), resolved as (
    update public.learning_content_needs n set status = 'fulfilled', fulfilled_by_course_id = selected.id, fulfilled_at = now()
      from matching m where n.id = m.id
    returning n.id
  ) select count(*) into affected from resolved;
  return affected;
end;
$$;

-- Guarda el avance de una inscripción (bloques vistos y último punto de lectura) y, si se pide, la completa.
create function public.save_learning_progress(p_enrollment_id uuid, p_user_id uuid, p_company_id uuid, p_progress jsonb, p_complete boolean)
returns public.learning_enrollments language plpgsql set search_path = public as $$
declare result public.learning_enrollments;
begin
  if jsonb_typeof(p_progress->'completed_block_ids') is distinct from 'array' then raise exception 'INVALID_LEARNING_PROGRESS'; end if;
  update public.learning_enrollments
     set progress = p_progress, progress_updated_at = now(),
         status = case when p_complete then 'completed' else status end,
         completed_at = case when p_complete then coalesce(completed_at, now()) else completed_at end
   where id = p_enrollment_id and user_id = p_user_id and company_id = p_company_id
  returning * into result;
  if result.id is null then raise exception 'ENROLLMENT_NOT_FOUND'; end if;
  return result;
end;
$$;

-- Registra un intento de prueba respetando el tope por hora y por día (bloquea la inscripción mientras cuenta).
-- Devuelve OK, HOUR_LIMIT o DAY_LIMIT.
create function public.record_learning_quiz_attempt(p_enrollment_id uuid, p_block_id text, p_answers jsonb, p_correct integer, p_total integer,
  p_passed boolean, p_max_per_hour integer, p_max_per_day integer)
returns text language plpgsql set search_path = public as $$
declare v_hour integer; v_day integer;
begin
  perform 1 from public.learning_enrollments where id = p_enrollment_id for update;
  if not found then raise exception 'ENROLLMENT_NOT_FOUND'; end if;
  select count(*) filter (where created_at >= now() - interval '1 hour'), count(*) into v_hour, v_day
    from public.learning_quiz_attempts
   where enrollment_id = p_enrollment_id and block_id = p_block_id and created_at >= now() - interval '1 day';
  if v_hour >= p_max_per_hour then return 'HOUR_LIMIT'; end if;
  if v_day >= p_max_per_day then return 'DAY_LIMIT'; end if;
  insert into public.learning_quiz_attempts (enrollment_id, block_id, answers, correct_count, total_count, passed)
    values (p_enrollment_id, p_block_id, p_answers, p_correct, p_total, p_passed);
  return 'OK';
end;
$$;

-- Guarda la meta de aprendizaje de la persona. `p_expected_version` evita pisar un cambio de otra pestaña
-- (0 si aún no tenía meta); si nada cambió, devuelve la meta tal cual.
create function public.save_learning_goal(p_user_id uuid, p_company_id uuid, p_expected_version integer, p_goal jsonb)
returns public.learning_goals language plpgsql set search_path = public as $$
declare existing public.learning_goals; result public.learning_goals; interests uuid[];
begin
  if not exists (select 1 from public.users where id = p_user_id and company_id = p_company_id) then raise exception 'LEARNING_CONTEXT_FORBIDDEN'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_company_id::text, 0));
  interests := array(select distinct value::uuid from jsonb_array_elements_text(coalesce(p_goal->'interested_skill_ids', '[]'::jsonb)) items(value));
  if cardinality(interests) > 12 or (select count(*) from public.skills where id = any(interests)) <> cardinality(interests) then
    raise exception 'INVALID_INTERESTS';
  end if;
  select * into existing from public.learning_goals where user_id = p_user_id and company_id = p_company_id;
  if found and existing.goal_summary = p_goal->>'goal_summary' and existing.project_context = coalesce(p_goal->>'project_context', '')
     and existing.desired_outcome = coalesce(p_goal->>'desired_outcome', '') and existing.interested_skill_ids = interests then
    return existing;
  end if;
  if coalesce(existing.version, 0) <> p_expected_version then raise exception 'LEARNING_CONTEXT_CONFLICT'; end if;
  insert into public.learning_goals (user_id, company_id, goal_summary, project_context, desired_outcome, interested_skill_ids)
    values (p_user_id, p_company_id, p_goal->>'goal_summary', coalesce(p_goal->>'project_context', ''), coalesce(p_goal->>'desired_outcome', ''), interests)
  on conflict (user_id, company_id) do update set goal_summary = excluded.goal_summary, project_context = excluded.project_context,
    desired_outcome = excluded.desired_outcome, interested_skill_ids = excluded.interested_skill_ids,
    version = learning_goals.version + 1, updated_at = now()
  returning * into result;
  return result;
end;
$$;
