-- 0001 · Revisión final antes de la entrega.
--
-- Cómo correrlo: pegar TODO el archivo en el SQL Editor de Supabase (primero en DEV) y ejecutarlo.
-- Es idempotente: se puede correr más de una vez. Va en una sola transacción: si algo falla, no queda nada a medias.
-- Hallazgos que cierra: PRV-01, DAT-14, DAT-10, DAT-07, DAT-06, DAT-09 / ADV-13 (grupos), ADV-12.
--
-- Nada de esto cambia lo que ya hace la app: son restricciones más estrictas y funciones nuevas.
-- Las funciones `submit_diagnostic_exam` y `save_company_group` todavía no las usa el código;
-- se enchufan en una rama aparte cuando este script ya esté aplicado.

begin;

-- ──────────────────────────────────────────────────────────────────────────────
-- PRV-01 · Dos versiones abiertas del mismo curso (carrera al pedir "versión nueva").
-- La app revisa antes de insertar, pero dos peticiones simultáneas pasan la revisión a la vez.
-- ──────────────────────────────────────────────────────────────────────────────
do $$
begin
  if exists (
    select 1 from public.courses
    where parent_course_id is not null and review_status in ('draft', 'in_review', 'rejected')
    group by parent_course_id having count(*) > 1
  ) then
    raise exception 'PRV-01: hay cursos con más de una versión abierta. Resuélvelos (archiva o borra las sobrantes) y vuelve a correr el script.';
  end if;
end;
$$;

create unique index if not exists courses_one_open_version_key
  on public.courses (parent_course_id)
  where parent_course_id is not null and review_status in ('draft', 'in_review', 'rejected');

-- ──────────────────────────────────────────────────────────────────────────────
-- DAT-14 · Tickets sin descripción.
-- ──────────────────────────────────────────────────────────────────────────────
update public.support_tickets set description = '(sin descripción)' where description is null or btrim(description) = '';
alter table public.support_tickets alter column description set not null;
alter table public.support_tickets drop constraint if exists support_tickets_description_check;
alter table public.support_tickets add constraint support_tickets_description_check
  check (char_length(btrim(description)) between 1 and 5000);

-- ──────────────────────────────────────────────────────────────────────────────
-- DAT-10 · Borrar un cargo dejaba a las personas "confirmadas" sin cargo.
-- Antes: `on delete set null (position_id)`. Ahora el borrado se rechaza (error 23503) mientras haya personas
-- con ese cargo; la app lo traduce a "reasigna a las personas primero". Es `no action` (no `restrict`) para que
-- borrar una empresa entera siga funcionando: sus personas y sus cargos se borran en la misma sentencia.
-- ──────────────────────────────────────────────────────────────────────────────
alter table public.users drop constraint if exists users_position_fkey;
alter table public.users add constraint users_position_fkey
  foreign key (position_id, company_id) references public.company_positions (id, company_id);
alter table public.users drop constraint if exists users_selected_position_fkey;
alter table public.users add constraint users_selected_position_fkey
  foreign key (selected_position_id, company_id) references public.company_positions (id, company_id);

-- ──────────────────────────────────────────────────────────────────────────────
-- DAT-07 · Examen diagnóstico: coherencia de lo guardado y empresa de cada examen.
-- ──────────────────────────────────────────────────────────────────────────────
-- La empresa con la que se hizo el examen: si la persona cambia de empresa, sus resultados no se mezclan
-- en los informes de la nueva. La app todavía no la lee; el trigger la llena sola al crear el examen.
alter table public.diagnostic_exams add column if not exists company_id uuid references public.companies (id) on delete cascade;
update public.diagnostic_exams e set company_id = u.company_id
  from public.users u where u.id = e.user_id and e.company_id is null;
create index if not exists diagnostic_exams_company_idx on public.diagnostic_exams (company_id);

create or replace function public.fill_exam_company() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.company_id is null then
    select company_id into new.company_id from public.users where id = new.user_id;
  end if;
  return new;
end;
$$;
drop trigger if exists diagnostic_exams_fill_company on public.diagnostic_exams;
create trigger diagnostic_exams_fill_company before insert on public.diagnostic_exams
  for each row execute function public.fill_exam_company();

alter table public.diagnostic_exams drop constraint if exists diagnostic_exams_completed_check;
alter table public.diagnostic_exams add constraint diagnostic_exams_completed_check
  check (status <> 'completed' or completed_at is not null);
alter table public.diagnostic_exams drop constraint if exists diagnostic_exams_counts_check;
alter table public.diagnostic_exams add constraint diagnostic_exams_counts_check
  check (correct_count is null or total_count is null or correct_count <= total_count);

alter table public.diagnostic_exam_questions drop constraint if exists diagnostic_exam_questions_correct_range_check;
alter table public.diagnostic_exam_questions add constraint diagnostic_exam_questions_correct_range_check
  check (correct_index < jsonb_array_length(options));
alter table public.diagnostic_exam_questions drop constraint if exists diagnostic_exam_questions_answer_range_check;
alter table public.diagnostic_exam_questions add constraint diagnostic_exam_questions_answer_range_check
  check (worker_answer_index is null or (worker_answer_index >= 0 and worker_answer_index < jsonb_array_length(options)));

-- Enviar el examen en una sola transacción: marcarlo completado y guardar las respuestas, o nada.
-- La calificación la hace el backend (que ya la tiene probada); aquí solo se guarda de forma atómica.
-- p_answers: [{ "question_id": uuid, "answer_index": int|null, "is_correct": bool }]
create or replace function public.submit_diagnostic_exam(
  p_exam_id uuid, p_user_id uuid, p_correct integer, p_total integer, p_answers jsonb
) returns void language plpgsql set search_path = public as $$
begin
  update public.diagnostic_exams
     set status = 'completed', completed_at = now(), correct_count = p_correct, total_count = p_total
   where id = p_exam_id and user_id = p_user_id and status = 'approved' and completed_at is null;
  if not found then raise exception 'ALREADY_SUBMITTED'; end if;

  update public.diagnostic_exam_questions q
     set worker_answer_index = a.answer_index, is_correct = a.is_correct
    from jsonb_to_recordset(coalesce(p_answers, '[]'::jsonb)) as a(question_id uuid, answer_index integer, is_correct boolean)
   where q.exam_id = p_exam_id and q.id = a.question_id;
end;
$$;

-- ──────────────────────────────────────────────────────────────────────────────
-- DAT-06 · `job_title_skills`: la clave del cargo debe ir siempre en minúsculas y sin espacios sobrantes.
-- Antes una ruta guardaba "Contador" y otra "contador": convivían dos filas y la lectura fallaba en silencio.
-- ──────────────────────────────────────────────────────────────────────────────
do $$
begin
  if exists (
    select 1 from public.job_title_skills group by lower(btrim(job_title)) having count(*) > 1
  ) then
    raise exception 'DAT-06: hay cargos duplicados en job_title_skills (solo cambian mayúsculas o espacios). Deja uno por cargo y vuelve a correr el script.';
  end if;
end;
$$;
update public.job_title_skills set job_title = lower(btrim(job_title)) where job_title <> lower(btrim(job_title));
alter table public.job_title_skills drop constraint if exists job_title_skills_key_check;
alter table public.job_title_skills add constraint job_title_skills_key_check check (job_title = lower(btrim(job_title)));

-- ──────────────────────────────────────────────────────────────────────────────
-- DAT-09 / ADV-13 · Grupos de empresa.
-- 1) Un miembro siempre es de la misma empresa que su grupo, aunque alguien escriba directo en la tabla.
-- 2) Crear o editar un grupo y sus miembros en una sola transacción (antes: grupo vacío si fallaba el segundo
--    paso, y dos ediciones a la vez dejaban miembros distintos de los pedidos).
-- ──────────────────────────────────────────────────────────────────────────────
create or replace function public.check_group_member_company() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select company_id from public.company_groups where id = new.group_id)
     is distinct from (select company_id from public.users where id = new.user_id) then
    raise exception 'GROUP_INVALID_MEMBERS';
  end if;
  return new;
end;
$$;
drop trigger if exists company_group_members_same_company on public.company_group_members;
create trigger company_group_members_same_company before insert or update on public.company_group_members
  for each row execute function public.check_group_member_company();

-- Devuelve { "id": uuid, "added": [uuid] } con quienes entraron al grupo en esta llamada.
-- El nombre repetido sale como 23505 (índice company_groups_company_name_key); lo demás, como excepción con texto.
create or replace function public.save_company_group(
  p_company_id uuid, p_group_id uuid, p_name text, p_user_ids uuid[], p_actor_id uuid default null
) returns jsonb language plpgsql set search_path = public as $$
declare
  v_users uuid[] := array(select distinct id from unnest(coalesce(p_user_ids, '{}'::uuid[])) items(id));
  v_group uuid;
  v_added uuid[];
begin
  if (select count(*) from public.users
       where id = any(v_users) and company_id = p_company_id and status = 'active' and role in ('Usuario', 'Admin'))
     <> cardinality(v_users) then
    raise exception 'GROUP_INVALID_MEMBERS';
  end if;

  if p_group_id is null then
    insert into public.company_groups (company_id, name, created_by) values (p_company_id, p_name, p_actor_id)
      returning id into v_group;
  else
    select id into v_group from public.company_groups where id = p_group_id and company_id = p_company_id for update;
    if v_group is null then raise exception 'GROUP_NOT_FOUND'; end if;
    update public.company_groups set name = p_name, updated_at = now() where id = v_group;
  end if;

  delete from public.company_group_members where group_id = v_group and user_id <> all (v_users);
  with inserted as (
    insert into public.company_group_members (group_id, user_id)
    select v_group, id from unnest(v_users) items(id)
    on conflict (group_id, user_id) do nothing
    returning user_id
  )
  select coalesce(array_agg(user_id), '{}') into v_added from inserted;

  return jsonb_build_object('id', v_group, 'added', to_jsonb(v_added));
end;
$$;

-- ──────────────────────────────────────────────────────────────────────────────
-- ADV-12 · Las vistas también quedan cerradas para anon y authenticated (antes solo las tablas).
-- Las funciones nuevas de este script nacen sin permiso para ellos por los privilegios por defecto de
-- 99_security.sql; aquí se repite explícito para quien corra el script sin esos defaults.
-- ──────────────────────────────────────────────────────────────────────────────
do $$
declare v record;
begin
  for v in select viewname from pg_views where schemaname = 'public' loop
    execute format('revoke all on public.%I from public, anon, authenticated', v.viewname);
  end loop;
end;
$$;
revoke all on function public.submit_diagnostic_exam(uuid, uuid, integer, integer, jsonb) from public, anon, authenticated;
revoke all on function public.save_company_group(uuid, uuid, text, uuid[], uuid) from public, anon, authenticated;
revoke all on function public.fill_exam_company() from public, anon, authenticated;
revoke all on function public.check_group_member_company() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.submit_diagnostic_exam(uuid, uuid, integer, integer, jsonb) to service_role;
    grant execute on function public.save_company_group(uuid, uuid, text, uuid[], uuid) to service_role;
  end if;
end;
$$;

commit;
