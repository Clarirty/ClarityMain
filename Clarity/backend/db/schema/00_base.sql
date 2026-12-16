-- Esquema de Clarity Learning. Todo vive en `public`; el único cliente es el backend (clave de servicio) y el acceso
-- público queda cerrado al final (99_security.sql). Los archivos se ejecutan en orden numérico.
--
-- Reglas para todas las tablas:
--   * Nombres en inglés, snake_case, en plural y con prefijo por área (company_, course_, learning_, diagnostic_...).
--   * Llave `id uuid` (o la pareja natural cuando la fila no existe sin sus dos partes).
--   * `created_at` obligatorio; `updated_at` con el trigger `touch_updated_at` en las tablas que se editan.
--   * Empresa = `company_id`, persona = `user_id`, cargo = `position_id`, siempre con llave foránea. El id de WorkOS
--     vive solo en companies, providers y users.
--   * Estados en texto con `check`.

-- Mantiene `updated_at` al día en cada edición.
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
