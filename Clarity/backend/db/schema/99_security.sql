-- Acceso: solo el backend (clave secreta, rol service_role) lee y escribe.
-- RLS activo y sin políticas en todas las tablas; anon y authenticated sin ningún permiso.

do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from public, anon, authenticated', t.tablename);
  end loop;
end;
$$;

-- Las vistas también (ADV-12): antes solo se cerraban las tablas y `course_catalog` conservaba los permisos por defecto.
do $$
declare
  v record;
begin
  for v in select viewname from pg_views where schemaname = 'public' loop
    execute format('revoke all on public.%I from public, anon, authenticated', v.viewname);
  end loop;
end;
$$;

revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- El backend entra con service_role (lo crea Supabase).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema public to service_role;
    grant all on all tables in schema public to service_role;
    grant all on all sequences in schema public to service_role;
    grant execute on all functions in schema public to service_role;
  end if;
end;
$$;

-- Lo que se cree después en este esquema nace igual de cerrado.
alter default privileges in schema public revoke all on tables from public, anon, authenticated;
alter default privileges in schema public revoke all on sequences from public, anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;
