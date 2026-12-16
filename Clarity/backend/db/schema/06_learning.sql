-- Aprendizaje: inscripciones, avance, intentos de prueba, necesidades de contenido y metas personales.

-- origin: self (se inscribió), assistant (por su meta), diagnostic (refuerzo del examen), company (lo asignó la empresa).
create table public.learning_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  origin text not null default 'self' check (origin in ('self', 'assistant', 'diagnostic', 'company')),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  assigned_at timestamptz,
  due_at timestamptz,
  -- Por qué se asignó (fuente, quién, necesidad que cubre...).
  assignment_reason jsonb not null default '{}'::jsonb check (jsonb_typeof(assignment_reason) = 'object'),
  progress jsonb not null default '{"completed_block_ids": [], "last_block_id": null}'::jsonb check (jsonb_typeof(progress) = 'object'),
  progress_updated_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, company_id, course_id)
);
create index learning_enrollments_course_idx on public.learning_enrollments (course_id);
create index learning_enrollments_company_idx on public.learning_enrollments (company_id, created_at desc);

create table public.learning_block_completions (
  enrollment_id uuid not null references public.learning_enrollments(id) on delete cascade,
  block_id text not null check (char_length(block_id) between 1 and 120),
  completed_at timestamptz not null default now(),
  primary key (enrollment_id, block_id)
);

create table public.learning_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.learning_enrollments(id) on delete cascade,
  block_id text not null check (char_length(block_id) between 1 and 120),
  answers jsonb not null check (jsonb_typeof(answers) = 'array'),
  correct_count integer not null check (correct_count >= 0),
  total_count integer not null check (total_count > 0),
  passed boolean not null,
  created_at timestamptz not null default now(),
  check (correct_count <= total_count)
);
create index learning_quiz_attempts_enrollment_block_idx on public.learning_quiz_attempts (enrollment_id, block_id, created_at desc);

-- Habilidades que una persona o empresa necesita y para las que aún no hay curso. Se cumplen al publicarse uno.
create table public.learning_content_needs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  source text not null check (source in ('diagnostic', 'company', 'assistant')),
  reason text not null default '' check (char_length(reason) <= 1500),
  due_at timestamptz,
  status text not null default 'open' check (status in ('open', 'fulfilled', 'cancelled')),
  fulfilled_by_course_id uuid references public.courses(id) on delete set null,
  fulfilled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index learning_content_needs_open_company_skill_idx on public.learning_content_needs (company_id, skill_id, created_at desc) where status = 'open';
create unique index learning_content_needs_open_key
  on public.learning_content_needs (company_id, coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), skill_id, source)
  where status = 'open';
create index learning_content_needs_user_idx on public.learning_content_needs (user_id);
create index learning_content_needs_skill_idx on public.learning_content_needs (skill_id) where status = 'open';
create index learning_content_needs_course_idx on public.learning_content_needs (fulfilled_by_course_id);

-- Meta de aprendizaje que la persona describe (alimenta sus recomendaciones y su examen).
create table public.learning_goals (
  user_id uuid not null references public.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  goal_summary text not null check (char_length(goal_summary) between 10 and 1000),
  project_context text not null default '' check (char_length(project_context) <= 1500),
  desired_outcome text not null default '' check (char_length(desired_outcome) <= 1000),
  interested_skill_ids uuid[] not null default '{}',
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, company_id)
);
create index learning_goals_company_idx on public.learning_goals (company_id);

create trigger learning_content_needs_touch before update on public.learning_content_needs
  for each row execute function public.touch_updated_at();
