-- Empresas cliente y su catálogo de cargos.

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  workos_organization_id text not null unique,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  status text not null default 'active' check (status in ('active', 'inactive')),
  admin_email text,
  -- Los administradores también se capacitan (reciben cursos y examen) además de las personas con rol Usuario.
  admins_train boolean not null default false,
  plan_name text not null default 'Por definir' check (char_length(plan_name) <= 120),
  description text not null default '' check (char_length(description) <= 2000),
  user_limit integer not null default 0 check (user_limit between 0 and 100000),
  course_creation_limit integer not null default 0 check (course_creation_limit between 0 and 100000),
  renewal_date date,
  special_permissions jsonb not null default '[]'::jsonb check (jsonb_typeof(special_permissions) = 'array'),
  -- Días para responder el examen diagnóstico; null = no vence. El plazo de los cursos lo trae cada curso.
  diagnostic_exam_due_days integer check (diagnostic_exam_due_days between 1 and 365),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Cargos válidos de cada empresa (los administra Clarity). De aquí eligen el admin al invitar y la persona al confirmar.
create table public.company_positions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  -- Permite que otras tablas exijan que el cargo sea de la misma empresa (llave compuesta).
  unique (id, company_id)
);
create unique index company_positions_company_name_key on public.company_positions (company_id, lower(btrim(name)));

create trigger companies_touch before update on public.companies
  for each row execute function public.touch_updated_at();
