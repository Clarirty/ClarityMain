-- Taxonomía de habilidades (categoría → subcategoría → habilidad) y habilidades aprobadas por cargo.

create table public.skill_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  order_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index skill_categories_name_key on public.skill_categories (lower(btrim(name)));

create table public.skill_subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.skill_categories(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  order_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index skill_subcategories_category_name_key on public.skill_subcategories (category_id, lower(btrim(name)));

-- Borrar una habilidad en uso se hace con las funciones de taxonomía, que limpian cada referencia: por eso `restrict`.
create table public.skills (
  id uuid primary key default gen_random_uuid(),
  subcategory_id uuid not null references public.skill_subcategories(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index skills_name_key on public.skills (lower(btrim(name)));
create index skills_subcategory_idx on public.skills (subcategory_id);

-- Habilidades que Developer aprobó para un cargo (por nombre, para todas las empresas): caché de la IA y del ajuste a mano.
create table public.job_title_skills (
  id uuid primary key default gen_random_uuid(),
  job_title text not null unique check (char_length(btrim(job_title)) between 1 and 120),
  skill_ids uuid[] not null default '{}',
  source text not null check (source in ('gemini', 'fallback', 'manual')),
  approved_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index job_title_skills_approved_by_idx on public.job_title_skills (approved_by);

create trigger skill_categories_touch before update on public.skill_categories
  for each row execute function public.touch_updated_at();
create trigger skill_subcategories_touch before update on public.skill_subcategories
  for each row execute function public.touch_updated_at();
create trigger skills_touch before update on public.skills
  for each row execute function public.touch_updated_at();
create trigger job_title_skills_touch before update on public.job_title_skills
  for each row execute function public.touch_updated_at();
