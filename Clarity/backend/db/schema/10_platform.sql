-- Plataforma: registros de actividad, textos de correos y solicitudes de acceso de la landing.

-- Una fila por petición que modifica datos (método, ruta y resultado; nunca el contenido).
-- Sin llaves foráneas a propósito: el registro sobrevive aunque se borre la persona o la empresa.
create table public.request_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid,
  company_id uuid,
  method text not null,
  path text not null,
  status integer not null,
  ip text
);
create index request_log_created_at_idx on public.request_log (created_at desc);
create index request_log_user_idx on public.request_log (user_id, created_at desc);

-- Eventos de negocio que solo se agregan (no se pueden modificar ni borrar).
-- `details` lleva solo ids, contadores y códigos: nunca textos de preguntas, prompts ni datos personales.
-- Sin llaves foráneas a propósito, igual que request_log.
create table public.audit_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  correlation_id uuid,
  actor_type text not null check (actor_type in ('developer', 'admin', 'employee', 'system')),
  actor_id uuid,
  company_id uuid,
  subject_type text not null check (subject_type <> ''),
  subject_id text,
  action text not null check (action <> ''),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object')
);
create index audit_events_company_idx on public.audit_events (company_id, occurred_at desc);
create index audit_events_correlation_idx on public.audit_events (correlation_id);
create index audit_events_subject_idx on public.audit_events (subject_type, subject_id);

create function public.audit_events_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'AUDIT_EVENTS_APPEND_ONLY';
end;
$$;
create trigger audit_events_no_change before update or delete on public.audit_events
  for each row execute function public.audit_events_append_only();
create trigger audit_events_no_truncate before truncate on public.audit_events
  for each statement execute function public.audit_events_append_only();

-- Textos editados de los correos del sistema (null = el texto original que trae la app).
create table public.email_templates (
  email_id text primary key,
  subject text,
  heading text,
  intro text,
  outro text,
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index email_templates_updated_by_idx on public.email_templates (updated_by);

-- Solicitudes de acceso del formulario de la landing. Guarda cuándo y qué versión de la autorización de datos se aceptó.
create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'contacted', 'discarded')),
  name text not null,
  job_title text not null,
  email text not null,
  phone text,
  company text not null,
  company_size text not null,
  country text not null,
  interests text[] not null default '{}',
  message text,
  consent_at timestamptz not null,
  consent_version text not null
);
create index access_requests_email_idx on public.access_requests (email, created_at desc);
create index access_requests_created_at_idx on public.access_requests (created_at desc);

create trigger email_templates_touch before update on public.email_templates
  for each row execute function public.touch_updated_at();
