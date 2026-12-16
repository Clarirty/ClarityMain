-- Personas, su empresa, perfil de la empresa, grupos, nómina cargada e invitaciones.

create table public.users (
  id uuid primary key default gen_random_uuid(),
  workos_user_id text unique,
  email text not null check (char_length(email) between 3 and 320),
  full_name text not null default '' check (char_length(full_name) <= 200),
  -- Developer: equipo de Clarity · Admin: responsable de una empresa · Usuario: persona de una empresa ·
  -- Provider: jefe o profesor de un proveedor de cursos (sin empresa; su proveedor está en provider_members).
  role text not null default 'Usuario' check (role in ('Developer', 'Admin', 'Usuario', 'Provider')),
  status text not null default 'active' check (status in ('active', 'inactive', 'suspended')),
  company_id uuid references public.companies(id) on delete cascade,
  position_id uuid,
  -- pending: aún no confirmó su cargo en /onboarding; confirmed: coincide con el asignado; mismatch: eligió otro.
  position_status text not null default 'confirmed' check (position_status in ('pending', 'confirmed', 'mismatch')),
  -- El cargo que eligió la persona cuando no coincide con el asignado por la empresa.
  selected_position_id uuid,
  -- false solo para cuentas nuevas que aún no confirmaron su nombre en /onboarding.
  onboarding_completed boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- El cargo debe ser de la empresa de la persona. Al borrar el cargo solo se vacía la columna del cargo.
  constraint users_position_fkey foreign key (position_id, company_id)
    references public.company_positions(id, company_id) on delete set null (position_id),
  constraint users_selected_position_fkey foreign key (selected_position_id, company_id)
    references public.company_positions(id, company_id) on delete set null (selected_position_id)
);
create unique index users_email_key on public.users (lower(email));
create index users_company_idx on public.users (company_id);
create index users_position_idx on public.users (position_id);
create index users_selected_position_idx on public.users (selected_position_id);

-- Lo que la empresa cuenta de sí misma en el onboarding de su responsable; alimenta cursos y exámenes.
create table public.company_profiles (
  company_id uuid primary key references public.companies(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  -- Datos confirmados a mano: { industry, location }. Solo claves con valor.
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  -- Perfil estructurado que se deriva de las respuestas (null = aún no generado).
  profile jsonb,
  profile_generated_at timestamptz,
  completed_by uuid references public.users(id) on delete set null,
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index company_profiles_completed_by_idx on public.company_profiles (completed_by);

-- Grupos de personas que arma el admin (p. ej. "Recursos Humanos").
create table public.company_groups (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index company_groups_company_name_key on public.company_groups (company_id, lower(btrim(name)));
create index company_groups_created_by_idx on public.company_groups (created_by);

create table public.company_group_members (
  group_id uuid not null references public.company_groups(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index company_group_members_user_idx on public.company_group_members (user_id);

-- Nómina que carga la empresa (archivo o a mano) antes de que cada persona tenga cuenta.
create table public.company_roster (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  -- Siempre en minúsculas: así la llave única sirve para actualizar la fila por correo (upsert).
  email text not null check (char_length(email) between 3 and 320 and email = lower(btrim(email))),
  full_name text check (char_length(full_name) <= 200),
  national_id text check (char_length(national_id) <= 40),
  position_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint company_roster_position_fkey foreign key (position_id, company_id)
    references public.company_positions(id, company_id) on delete set null (position_id),
  unique (company_id, email)
);
create index company_roster_position_idx on public.company_roster (position_id);

-- Invitación a una organización de WorkOS: una empresa, un proveedor o el equipo interno de Clarity. Por eso se
-- guarda el id de la organización en WorkOS y no una llave a companies.
create table public.user_invitations (
  id uuid primary key default gen_random_uuid(),
  workos_organization_id text not null check (workos_organization_id <> ''),
  email text not null check (char_length(email) between 3 and 320),
  -- Nombre que se le da a la cuenta de WorkOS al aceptar.
  name text check (char_length(name) <= 200),
  -- Rol de WorkOS con el que entra (p. ej. admin); null = el rol por defecto.
  role_slug text check (char_length(role_slug) <= 60),
  token text not null unique,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid references public.users(id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
-- Una sola invitación pendiente por correo y organización.
create unique index user_invitations_pending_key on public.user_invitations (workos_organization_id, lower(email)) where status = 'pending';
create index user_invitations_organization_status_idx on public.user_invitations (workos_organization_id, status);
create index user_invitations_email_idx on public.user_invitations (lower(email));
create index user_invitations_invited_by_idx on public.user_invitations (invited_by);

-- Cada carga masiva de invitaciones y su resultado.
create table public.invitation_batches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  uploaded_by uuid references public.users(id) on delete set null,
  file_name text not null check (char_length(file_name) <= 255),
  total_count integer not null check (total_count >= 0),
  sent_count integer not null default 0 check (sent_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  failures jsonb not null default '[]'::jsonb check (jsonb_typeof(failures) = 'array'),
  created_at timestamptz not null default now()
);
create index invitation_batches_company_idx on public.invitation_batches (company_id, created_at desc);
create index invitation_batches_uploaded_by_idx on public.invitation_batches (uploaded_by);

create trigger users_touch before update on public.users
  for each row execute function public.touch_updated_at();
create trigger company_profiles_touch before update on public.company_profiles
  for each row execute function public.touch_updated_at();
create trigger company_groups_touch before update on public.company_groups
  for each row execute function public.touch_updated_at();
create trigger company_roster_touch before update on public.company_roster
  for each row execute function public.touch_updated_at();
