-- Proveedores: corporaciones habilitadas para subir cursos (su organización también existe en WorkOS).

create table public.providers (
  id uuid primary key default gen_random_uuid(),
  workos_organization_id text not null unique,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  contact_email text check (char_length(contact_email) <= 320),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now()
);

-- Personas que además son jefe (owner) o profesor (instructor) de un proveedor. Cada persona, en un solo proveedor.
create table public.provider_members (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers(id) on delete cascade,
  user_id uuid not null unique references public.users(id) on delete cascade,
  role text not null check (role in ('owner', 'instructor')),
  created_at timestamptz not null default now()
);
create index provider_members_provider_idx on public.provider_members (provider_id);
