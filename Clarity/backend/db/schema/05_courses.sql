-- Cursos, a quién van dirigidos, su contenido evaluable y su flujo de revisión.

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (char_length(description) <= 5000),
  level text check (level in ('beginner', 'intermediate', 'advanced')),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  -- Versión visible del curso ("1.0", "1.1"...). Las versiones nuevas de un curso aprobado apuntan a la anterior.
  version text not null default '1.0' check (char_length(version) <= 20),
  parent_course_id uuid references public.courses(id) on delete set null,
  content_blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(content_blocks) = 'array'),
  -- Cuántos bloques tiene: las listas lo muestran sin traer el contenido.
  lesson_count integer not null generated always as (jsonb_array_length(content_blocks)) stored,
  duration_hours numeric(6, 2) check (duration_hours >= 0),
  thumbnail_url text,
  -- Evita crear dos veces el mismo curso si el navegador reintenta.
  creation_key uuid unique,
  created_by uuid references public.users(id) on delete set null,
  -- Curso propio de una empresa (lo creó su admin); null = de Clarity o de un proveedor.
  owner_company_id uuid references public.companies(id) on delete cascade,
  provider_id uuid references public.providers(id) on delete restrict,
  -- public: para las empresas de course_audiences (o solo su dueña); global: para todas.
  visibility text not null default 'public' check (visibility in ('public', 'global')),
  review_status text not null default 'approved' check (review_status in ('draft', 'in_review', 'approved', 'rejected')),
  review_notes text,
  review_claimed_by uuid references public.users(id) on delete set null,
  review_claimed_at timestamptz,
  -- Días para completarlo desde que se asigna a una persona; null = no vence.
  due_days integer check (due_days between 1 and 365),
  -- Obligatorio para todas las personas de la empresa dueña.
  mandatory boolean not null default false,
  -- No aparece en el catálogo: solo lo reciben las personas y grupos elegidos (course_recipients).
  unlisted boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not mandatory or visibility = 'public'),
  check (not unlisted or (visibility = 'public' and not mandatory)),
  check (owner_company_id is not null or (not mandatory and not unlisted))
);
create index courses_status_idx on public.courses (status);
create index courses_parent_idx on public.courses (parent_course_id);
create index courses_created_by_idx on public.courses (created_by);
create index courses_owner_company_idx on public.courses (owner_company_id);
create index courses_provider_idx on public.courses (provider_id);
create index courses_review_claimed_by_idx on public.courses (review_claimed_by);

-- Empresas a las que va dirigido un curso con visibilidad `public` (Developer las elige).
create table public.course_audiences (
  course_id uuid not null references public.courses(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  primary key (course_id, company_id)
);
create index course_audiences_company_idx on public.course_audiences (company_id);

create table public.course_skills (
  course_id uuid not null references public.courses(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (course_id, skill_id)
);
create index course_skills_skill_idx on public.course_skills (skill_id);

create table public.course_quizzes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (char_length(title) <= 200),
  order_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index course_quizzes_course_idx on public.course_quizzes (course_id, order_index);

create table public.course_quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.course_quizzes(id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 1 and 2000),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) >= 2),
  correct_index integer not null check (correct_index >= 0),
  order_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index course_quiz_questions_quiz_idx on public.course_quiz_questions (quiz_id, order_index);

-- Historial del flujo de revisión de cursos de proveedor: una fila por acción.
create table public.course_review_events (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  event text not null check (event in ('submitted', 'withdrawn', 'claimed', 'released', 'approved', 'rejected', 'version_created')),
  actor_id uuid references public.users(id) on delete set null,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);
create index course_review_events_course_idx on public.course_review_events (course_id, created_at);
create index course_review_events_actor_idx on public.course_review_events (actor_id);

-- Personas o grupos de una empresa que reciben un curso no listado.
create table public.course_recipients (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  group_id uuid references public.company_groups(id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((user_id is null) <> (group_id is null))
);
create unique index course_recipients_user_key on public.course_recipients (course_id, company_id, user_id) where user_id is not null;
create unique index course_recipients_group_key on public.course_recipients (course_id, company_id, group_id) where group_id is not null;
create index course_recipients_company_idx on public.course_recipients (company_id);
create index course_recipients_user_idx on public.course_recipients (user_id) where user_id is not null;
create index course_recipients_group_idx on public.course_recipients (group_id) where group_id is not null;

-- Cómo llega a una empresa un curso que no es suyo (de Clarity o de un proveedor). Sin fila = sugerido.
create table public.course_company_access (
  company_id uuid not null references public.companies(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  mode text not null check (mode in ('suggested', 'mandatory', 'unlisted')),
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (company_id, course_id)
);
create index course_company_access_course_idx on public.course_company_access (course_id);
create index course_company_access_updated_by_idx on public.course_company_access (updated_by);

-- Lectura de un curso como la usa la API: con sus habilidades (por nombre), sus empresas destino,
-- el nombre del proveedor y el de quien tomó la revisión.
-- Solo se lee: las escrituras van a courses, course_skills y course_audiences.
create view public.course_catalog with (security_invoker = true) as
select
  c.*,
  coalesce((
    select array_agg(s.name order by s.name)
    from public.course_skills cs join public.skills s on s.id = cs.skill_id
    where cs.course_id = c.id
  ), '{}'::text[]) as competencies,
  coalesce((
    select array_agg(cs.skill_id order by cs.skill_id)
    from public.course_skills cs
    where cs.course_id = c.id
  ), '{}'::uuid[]) as skill_ids,
  coalesce((
    select array_agg(a.company_id order by a.company_id)
    from public.course_audiences a
    where a.course_id = c.id
  ), '{}'::uuid[]) as audience_company_ids,
  (select p.name from public.providers p where p.id = c.provider_id) as provider_name,
  (select coalesce(u.full_name, u.email) from public.users u where u.id = c.review_claimed_by) as review_claimed_name
from public.courses c;

create trigger courses_touch before update on public.courses
  for each row execute function public.touch_updated_at();
create trigger course_quizzes_touch before update on public.course_quizzes
  for each row execute function public.touch_updated_at();
create trigger course_quiz_questions_touch before update on public.course_quiz_questions
  for each row execute function public.touch_updated_at();
create trigger course_company_access_touch before update on public.course_company_access
  for each row execute function public.touch_updated_at();
