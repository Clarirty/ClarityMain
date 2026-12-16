-- Desafíos: ejercicios prácticos que corrige el servidor.
-- El contenido de cada desafío vive en el código (backend/services/challenges/catalog); la base guarda solo qué
-- está publicado, qué le tocó a cada persona y lo que hizo.

-- Qué desafíos están publicados y en qué versión (lo decide Developer).
create table public.challenge_publications (
  challenge_id text primary key check (challenge_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(challenge_id) <= 80),
  status text not null check (status in ('published', 'retired')),
  version integer not null check (version >= 1),
  changed_by uuid references public.users(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index challenge_publications_changed_by_idx on public.challenge_publications (changed_by);

-- Cada vez que alguien publica o retira un desafío.
create table public.challenge_publication_log (
  id uuid primary key default gen_random_uuid(),
  challenge_id text not null check (length(challenge_id) between 1 and 80),
  status text not null check (status in ('published', 'retired')),
  version integer not null check (version >= 1),
  changed_by uuid references public.users(id) on delete set null,
  changed_at timestamptz not null default now()
);
create index challenge_publication_log_challenge_idx on public.challenge_publication_log (challenge_id, changed_at desc);
create index challenge_publication_log_changed_by_idx on public.challenge_publication_log (changed_by);

-- Una fila por persona y desafío. `revision` evita que dos pestañas pisen el mismo avance.
create table public.challenge_progress (
  user_id uuid not null references public.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  challenge_id text not null check (length(challenge_id) between 1 and 80),
  version integer not null check (version >= 1),
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object'),
  runs integer not null default 0 check (runs >= 0),
  first_score integer check (first_score between 0 and 100),
  best_score integer check (best_score between 0 and 100),
  completed_at timestamptz,
  revision integer not null default 1 check (revision >= 1),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, company_id, challenge_id)
);
create index challenge_progress_company_idx on public.challenge_progress (company_id, challenge_id);

-- Historial completo de lo que hizo cada persona (cada respuesta, cada reinicio).
create table public.challenge_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  challenge_id text not null check (length(challenge_id) between 1 and 80),
  version integer not null check (version >= 1),
  kind text not null check (kind in ('answer', 'restart', 'complete')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now()
);
create index challenge_events_person_idx on public.challenge_events (user_id, company_id, created_at desc);
create index challenge_events_company_idx on public.challenge_events (company_id);
create index challenge_events_challenge_idx on public.challenge_events (challenge_id, created_at desc);

-- Desafíos del día: qué le tocó a cada persona, con su modo (rutina o intensivo) y el motivo.
create table public.challenge_assignments (
  user_id uuid not null references public.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  day date not null,
  slot integer not null check (slot between 0 and 9),
  challenge_id text not null check (length(challenge_id) between 1 and 80),
  mode text not null check (mode in ('routine', 'intensive')),
  reason jsonb not null default '{}'::jsonb check (jsonb_typeof(reason) = 'object'),
  created_at timestamptz not null default now(),
  primary key (user_id, company_id, day, slot)
);
create index challenge_assignments_challenge_idx on public.challenge_assignments (user_id, company_id, challenge_id);
create index challenge_assignments_company_idx on public.challenge_assignments (company_id);
