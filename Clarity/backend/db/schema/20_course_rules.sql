-- Reglas de cursos que vive la base: cupo de cursos propios, autoría, borradores de quien se va y quién puede ver
-- o recibir un curso. Las usan las funciones de 21_course_functions.sql.

-- Cupo de cursos propios por empresa (serializa creaciones simultáneas) y autoría inmutable.
-- Quitar el autor (created_by -> null, al borrar a la persona) sí se permite.
create function public.enforce_company_course_limit() returns trigger language plpgsql set search_path = public as $$
declare maximum integer;
begin
  if tg_op = 'UPDATE' then
    if old.created_by is not null and (
      (new.created_by is distinct from old.created_by and new.created_by is not null)
      or new.owner_company_id is distinct from old.owner_company_id
    ) then
      raise exception 'COURSE_OWNERSHIP_IMMUTABLE';
    end if;
    return new;
  end if;
  if new.owner_company_id is null then return new; end if;
  select course_creation_limit into maximum from public.companies where id = new.owner_company_id for update;
  if not found then raise exception 'COMPANY_NOT_FOUND'; end if;
  if (select count(*) from public.courses where owner_company_id = new.owner_company_id) >= maximum then
    raise exception 'COURSE_LIMIT_REACHED';
  end if;
  return new;
end;
$$;
create trigger courses_enforce_company_limit before insert or update on public.courses
  for each row execute function public.enforce_company_course_limit();

-- Los borradores de una persona se borran con ella, salvo que alguien más ya esté inscrito.
create function public.delete_user_course_drafts() returns trigger language plpgsql set search_path = public as $$
begin
  delete from public.courses c
   where c.created_by = old.id and c.status = 'draft'
     and not exists (select 1 from public.learning_enrollments e where e.course_id = c.id and e.user_id <> old.id);
  return old;
end;
$$;
create trigger users_delete_course_drafts before delete on public.users
  for each row execute function public.delete_user_course_drafts();

-- La persona se capacita en su empresa: activa y con rol Usuario, o Admin si la empresa lo permite.
create function public.receives_training(p_user_id uuid, p_company_id uuid) returns boolean
language sql stable set search_path = public as $$
  select exists (
    select 1 from public.users person join public.companies company on company.id = person.company_id
     where person.id = p_user_id and person.company_id = p_company_id and person.status = 'active'
       and (person.role = 'Usuario' or (person.role = 'Admin' and company.admins_train)));
$$;

-- La persona es destinataria del curso en su empresa (directamente o por uno de sus grupos).
create function public.is_course_recipient(p_course_id uuid, p_company_id uuid, p_user_id uuid) returns boolean
language sql stable set search_path = public as $$
  select exists (
    select 1 from public.course_recipients recipient
      left join public.company_group_members member on member.group_id = recipient.group_id
     where recipient.course_id = p_course_id and recipient.company_id = p_company_id
       and coalesce(recipient.user_id, member.user_id) = p_user_id);
$$;

-- La empresa puede ver el curso: es suyo, es global o va dirigido a ella (sin mirar si está publicado).
create function public.course_reaches_company(p_course public.courses, p_company_id uuid) returns boolean
language sql stable set search_path = public as $$
  select p_course.owner_company_id = p_company_id or p_course.visibility = 'global'
      or exists (select 1 from public.course_audiences audience where audience.course_id = p_course.id and audience.company_id = p_company_id);
$$;

-- Publicado y al alcance de la empresa.
create function public.course_visible_to_company(p_course public.courses, p_company_id uuid) returns boolean
language sql stable set search_path = public as $$
  select p_course.status = 'published' and public.course_reaches_company(p_course, p_company_id);
$$;

-- Cómo llega el curso a la empresa: suggested (catálogo), mandatory (a todos) o unlisted (a los elegidos).
-- Los cursos propios guardan su modo en el curso; los demás, en course_company_access (sin fila = suggested).
create function public.course_access_mode(p_course public.courses, p_company_id uuid) returns text
language sql stable set search_path = public as $$
  select case
    when p_course.owner_company_id = p_company_id then
      case when p_course.unlisted then 'unlisted' when p_course.mandatory then 'mandatory' else 'suggested' end
    else coalesce((select access.mode from public.course_company_access access
                    where access.company_id = p_company_id and access.course_id = p_course.id), 'suggested')
  end;
$$;

-- Quién puede editar o borrar un curso. Borrador: su autor (o Developer). Publicado o archivado: Developer, o el
-- Admin de la empresa dueña si el curso no llega a otras empresas.
create function public.assert_course_manageable(p_course public.courses, p_actor_id uuid, p_actor_role text, p_company_id uuid)
returns void language plpgsql stable set search_path = public as $$
begin
  if p_actor_id is null or coalesce(p_actor_role, '') not in ('Developer', 'Admin') then raise exception 'COURSE_FORBIDDEN'; end if;
  if p_actor_role = 'Developer' then return; end if;
  if p_course.status = 'draft' then
    if p_course.created_by is distinct from p_actor_id then raise exception 'COURSE_FORBIDDEN'; end if;
    return;
  end if;
  if p_company_id is null or p_course.owner_company_id is distinct from p_company_id or p_course.visibility = 'global'
     or exists (select 1 from public.course_audiences audience where audience.course_id = p_course.id and audience.company_id <> p_company_id) then
    raise exception 'COURSE_FORBIDDEN';
  end if;
end;
$$;
