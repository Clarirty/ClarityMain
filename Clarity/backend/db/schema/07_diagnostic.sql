-- Examen diagnóstico: exámenes de cada persona, bancos automáticos por empresa y cargo, y su cola de generación.

-- Resumen saneado del contexto de la empresa con el que se generó un banco (para saber qué vio la IA).
create table public.diagnostic_context_snapshots (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  context_hash text not null check (context_hash ~ '^[0-9a-f]{64}$'),
  source text not null check (source in ('profile', 'answers')),
  brief jsonb not null check (jsonb_typeof(brief) = 'object'),
  created_at timestamptz not null default now(),
  unique (company_id, context_hash)
);

-- Banco de preguntas de un cargo de una empresa. Solo uno activo (generando o listo) por empresa y cargo.
create table public.diagnostic_banks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  position_key text not null check (position_key <> ''),
  position_name text not null check (position_name <> ''),
  status text not null default 'generating' check (status in ('generating', 'ready', 'failed', 'retired')),
  skill_ids uuid[],
  -- Sin contexto suficiente de la empresa el banco se genera solo con el cargo (sin snapshot).
  context_snapshot_id uuid references public.diagnostic_context_snapshots(id),
  variants_expected smallint not null check (variants_expected between 1 and 3),
  created_by uuid references public.users(id) on delete set null,
  requested_via text not null check (requested_via in ('bulk_button', 'new_position', 'retry', 'manual_lab')),
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  retired_at timestamptz,
  retired_by uuid references public.users(id) on delete set null,
  retired_reason text
);
create unique index diagnostic_banks_active_key on public.diagnostic_banks (company_id, position_key) where status in ('generating', 'ready');
create index diagnostic_banks_company_idx on public.diagnostic_banks (company_id);
create index diagnostic_banks_snapshot_idx on public.diagnostic_banks (context_snapshot_id);
create index diagnostic_banks_created_by_idx on public.diagnostic_banks (created_by);
create index diagnostic_banks_retired_by_idx on public.diagnostic_banks (retired_by);

create table public.diagnostic_bank_variants (
  id uuid primary key default gen_random_uuid(),
  bank_id uuid not null references public.diagnostic_banks(id) on delete cascade,
  variant_no smallint not null check (variant_no >= 1),
  status text not null default 'generating' check (status in ('generating', 'ready', 'failed')),
  ready_at timestamptz,
  created_at timestamptz not null default now(),
  unique (bank_id, variant_no)
);

create table public.diagnostic_bank_questions (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.diagnostic_bank_variants(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  order_index integer not null,
  question_text text not null check (question_text <> ''),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) >= 2),
  correct_index integer not null check (correct_index >= 0),
  rationale text,
  facet text,
  difficulty text,
  flagged_at timestamptz,
  flagged_by uuid references public.users(id) on delete set null,
  flag_reason text,
  retired_at timestamptz,
  created_at timestamptz not null default now(),
  unique (variant_id, order_index)
);
create index diagnostic_bank_questions_skill_idx on public.diagnostic_bank_questions (skill_id);
create index diagnostic_bank_questions_flagged_by_idx on public.diagnostic_bank_questions (flagged_by);

-- Cola de trabajos de IA: generar una variante de banco o entregar el examen a una persona.
create table public.diagnostic_generation_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('bank_variant', 'assignment')),
  company_id uuid references public.companies(id) on delete cascade,
  bank_id uuid references public.diagnostic_banks(id) on delete cascade,
  variant_no smallint check (variant_no >= 1),
  user_id uuid references public.users(id) on delete cascade,
  position_key text,
  dedupe_key text not null check (dedupe_key <> ''),
  priority smallint not null default 1 check (priority in (0, 1)),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'waiting_quota', 'retrying', 'succeeded', 'failed', 'cancelled', 'held')),
  attempts smallint not null default 0 check (attempts >= 0),
  max_attempts smallint not null default 5 check (max_attempts >= 1),
  next_attempt_at timestamptz not null default now(),
  locked_by text,
  locked_until timestamptz,
  error_code text,
  error_detail text,
  requested_by uuid references public.users(id) on delete set null,
  requested_via text not null,
  correlation_id uuid not null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  check ((kind = 'bank_variant' and bank_id is not null and variant_no is not null) or (kind = 'assignment' and user_id is not null))
);
-- Imposible duplicar un trabajo activo con la misma llave.
create unique index diagnostic_generation_jobs_dedupe_key on public.diagnostic_generation_jobs (dedupe_key)
  where status in ('queued', 'running', 'waiting_quota', 'retrying', 'held');
create index diagnostic_generation_jobs_claim_idx on public.diagnostic_generation_jobs (priority, created_at)
  where status in ('queued', 'running', 'waiting_quota', 'retrying');
create index diagnostic_generation_jobs_company_idx on public.diagnostic_generation_jobs (company_id, status);
create index diagnostic_generation_jobs_bank_idx on public.diagnostic_generation_jobs (bank_id);
create index diagnostic_generation_jobs_user_idx on public.diagnostic_generation_jobs (user_id);
create index diagnostic_generation_jobs_requested_by_idx on public.diagnostic_generation_jobs (requested_by);

-- Una fila por llamada a la IA. No guarda el prompt ni la respuesta (privacidad): solo su huella.
create table public.diagnostic_generation_runs (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.diagnostic_generation_jobs(id) on delete cascade,
  model text,
  prompt_version text not null,
  context_hash text,
  prompt_sha256 text not null,
  skills_requested uuid[] not null default '{}',
  skills_accepted uuid[] not null default '{}',
  outcome text not null check (outcome in ('ok', 'quota', 'timeout', 'invalid', 'unavailable', 'not_configured')),
  reject_reasons jsonb,
  duration_ms integer check (duration_ms >= 0),
  tokens_in integer check (tokens_in >= 0),
  tokens_out integer check (tokens_out >= 0),
  retry_after_seconds integer,
  started_at timestamptz not null default now()
);
create index diagnostic_generation_runs_job_idx on public.diagnostic_generation_runs (job_id, started_at);

-- Pausa global de un proveedor de IA cuando se agota la cuota.
create table public.ai_quota_state (
  provider text primary key,
  paused_until timestamptz,
  reason text,
  updated_at timestamptz not null default now()
);

-- Si los exámenes automáticos de una empresa se publican solos o quedan retenidos para revisión.
create table public.diagnostic_company_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  auto_publish boolean not null default true,
  paused_at timestamptz,
  paused_by uuid references public.users(id) on delete set null,
  paused_reason text,
  updated_at timestamptz not null default now()
);
create index diagnostic_company_settings_paused_by_idx on public.diagnostic_company_settings (paused_by);

-- Examen de una persona (cada versión nueva reemplaza a la anterior sin responder).
-- source: manual (lo armó Developer en el Laboratorio) o auto_company (salió del banco de su empresa y cargo).
create table public.diagnostic_exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  -- Cargo con el que se hizo el examen (queda como estaba aunque la persona cambie de cargo).
  job_title text not null check (char_length(job_title) between 1 and 120),
  version integer not null default 1 check (version > 0),
  status text not null default 'draft' check (status in ('draft', 'approved', 'completed')),
  source text not null default 'manual' check (source in ('manual', 'auto_company')),
  bank_variant_id uuid references public.diagnostic_bank_variants(id) on delete set null,
  shuffle_seed text,
  context_hash text,
  created_by uuid references public.users(id) on delete set null,
  assigned_by_job uuid references public.diagnostic_generation_jobs(id) on delete set null,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  assigned_at timestamptz,
  first_opened_at timestamptz,
  completed_at timestamptz,
  correct_count integer check (correct_count >= 0),
  total_count integer check (total_count >= 0),
  unique (user_id, version)
);
create index diagnostic_exams_variant_idx on public.diagnostic_exams (bank_variant_id);
create index diagnostic_exams_created_by_idx on public.diagnostic_exams (created_by);
create index diagnostic_exams_job_idx on public.diagnostic_exams (assigned_by_job);

create table public.diagnostic_exam_questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.diagnostic_exams(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  bank_question_id uuid references public.diagnostic_bank_questions(id) on delete set null,
  order_index integer not null,
  question_text text not null check (question_text <> ''),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) >= 2),
  correct_index integer not null check (correct_index >= 0),
  rationale text,
  facet text,
  difficulty text,
  worker_answer_index integer,
  is_correct boolean
);
create index diagnostic_exam_questions_exam_idx on public.diagnostic_exam_questions (exam_id, order_index);
create index diagnostic_exam_questions_skill_idx on public.diagnostic_exam_questions (skill_id);
create index diagnostic_exam_questions_bank_question_idx on public.diagnostic_exam_questions (bank_question_id);

create trigger ai_quota_state_touch before update on public.ai_quota_state
  for each row execute function public.touch_updated_at();
create trigger diagnostic_company_settings_touch before update on public.diagnostic_company_settings
  for each row execute function public.touch_updated_at();
