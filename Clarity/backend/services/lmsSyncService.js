import { supabase } from '../config/supabase.js';
import { escapeLike } from '../utils/escapeLike.js';

/**
 * Puente entre WorkOS (identidad) y las tablas reales de esta app
 * (`public.companies`/`public.users`). Puerto casi literal de
 * ClarityAuth/lib/lms-sync.ts — acá `supabase` ya apunta al schema `public`
 * por defecto (ver config/supabase.js), así que no hace falta un cliente
 * aparte como allá.
 *
 * Nunca bloquea el flujo de WorkOS si falla: el login real de esta app
 * depende de estas tablas, no de WorkOS todavía (ver Fase 6 del plan de
 * migración), así que un fallo acá solo se registra, no se relanza.
 */

/** Crea la fila de la empresa. Siempre nueva: no busca coincidencias por nombre. `fields`: admin_email, status... */
export async function createLmsCompany(name, workosOrganizationId, fields = {}) {
  const { error } = await supabase
    .from('companies')
    .insert({ ...fields, name, workos_organization_id: workosOrganizationId });

  // 23505: otra petición ya la creó a la vez; no hay nada que hacer.
  if (error && error.code !== '23505') {
    console.error('No se pudo crear la empresa en la base de Clarity Learning:', error);
  }
}

/**
 * Vincula (o crea) el usuario real de la app al aceptar una invitación.
 *
 * Si el correo ya existe en `public.users` (persona con cuenta y contraseña
 * previas), solo se le agrega `workos_user_id` — no se toca nada más de su
 * fila (ni `company_id`, ni `role`, ni `status`), porque esos son datos de
 * negocio de la app, no de autenticación. Si no existe, se crea una fila
 * nueva con `password` en null (a partir de ahora entra por WorkOS).
 *
 * Lanza si no puede dejar a la persona vinculada: quien la llama (aceptar una invitación) debe deshacer lo que
 * ya hizo, no dejarla con membresía pero sin fila en el LMS.
 */
export async function linkLmsUser({ email, fullName, workosUserId, workosOrganizationId }) {
  const { data: existing, error: lookupError } = await supabase
    .from('users')
    .select('id, company_id')
    .ilike('email', escapeLike(email))
    .maybeSingle();

  if (lookupError) {
    console.error('No se pudo buscar el usuario en la base de Clarity Learning:', lookupError);
    throw lookupError;
  }

  const { data: company, error: companyLookupError } = await supabase
    .from('companies')
    .select('id')
    .eq('workos_organization_id', workosOrganizationId)
    .maybeSingle();

  if (companyLookupError) {
    console.error('No se pudo buscar la empresa en la base de Clarity Learning:', companyLookupError);
    // Sin saber la empresa no se puede vincular bien: crear la fila sin empresa dejaría a la persona sin acceso.
    throw companyLookupError;
  }

  if (existing) {
    // Se completa la empresa si la fila no tenía ninguna (sin ella las rutas de empresa la rechazan) y se cambia si
    // la persona fue invitada a otra: queda en la nueva, con el cargo y el onboarding por rehacer (el cargo de la
    // empresa anterior no sirve en la nueva; la llave compuesta (cargo, empresa) lo rechazaría).
    const changesCompany = Boolean(company?.id) && existing.company_id !== company.id;
    const { error } = await supabase
      .from('users')
      .update({
        workos_user_id: workosUserId,
        ...(changesCompany && existing.company_id
          ? { company_id: company.id, position_id: null, selected_position_id: null, position_status: 'pending', onboarding_completed: false }
          : changesCompany ? { company_id: company.id } : {}),
      })
      .eq('id', existing.id);
    if (error) {
      console.error('No se pudo vincular el usuario existente con WorkOS:', error);
      throw error;
    }
    return;
  }

  const { error: insertError } = await supabase.from('users').insert({
    email,
    full_name: fullName,
    workos_user_id: workosUserId,
    company_id: company?.id ?? null,
    // Cuenta nueva: todavía no confirmó su nombre ni su cargo en /onboarding.
    onboarding_completed: false,
    position_status: 'pending',
  });

  // 23505: otra petición creó al usuario a la vez (doble callback); ya existe, no es un fallo.
  if (insertError && insertError.code !== '23505') {
    console.error('No se pudo crear el usuario en la base de Clarity Learning:', insertError);
    throw insertError;
  }
}
