import { supabase } from '../config/supabase.js';
import { getWorkosClient } from '../config/workos.js';
import { MAX_POSITION_NAME_LENGTH, cleanPositionName, findPosition } from '../utils/positionKey.js';
import { listCompanyPositions } from './positionService.js';
import { assignInBackground } from './diagnostic/assignment/index.js';

/**
 * Pasos posteriores a la invitación (/onboarding): confirmar el nombre y el cargo. La identidad ya viene
 * resuelta por la ruta (`identity`); aquí solo se validan los datos y se guardan.
 */
const fail = (status, message) => Object.assign(new Error(message), { status });

/**
 * Guarda el nombre que la persona confirma (ver linkLmsUser: una cuenta nueva arranca con
 * `onboarding_completed: false` y el nombre que puso quien la invitó, o el correo si no había nada).
 * Nombre y apellido llegan por separado para no tener que adivinar dónde cortar un apellido de dos palabras.
 */
const MAX_NAME_PART_LENGTH = 100;

export async function saveOnboardingName(identity, auth, input, { db = supabase, workos = getWorkosClient, positions = listCompanyPositions } = {}) {
  const firstName = typeof input?.firstName === 'string' ? input.firstName.trim() : '';
  const lastName = typeof input?.lastName === 'string' ? input.lastName.trim() : '';
  if (!firstName) throw fail(400, 'El nombre es requerido.');
  // Juntos caben en users.full_name (200): sin tope, la base respondía un 500 genérico y WorkOS recibía el valor sin acotar.
  if (firstName.length > MAX_NAME_PART_LENGTH || lastName.length > MAX_NAME_PART_LENGTH) throw fail(400, `El nombre y el apellido admiten hasta ${MAX_NAME_PART_LENGTH} caracteres cada uno.`);
  if (!identity?.id) throw fail(400, 'Esta cuenta no tiene un perfil que completar.');
  const fullName = [firstName, lastName].filter(Boolean).join(' ');

  // Este paso marca el onboarding como terminado: una persona de empresa no lo cierra sin cargo (si falló el paso del
  // cargo, quedaría sin cargo, sin examen y sin pantalla para elegirlo). Si la empresa aún no tiene cargos, no hay qué elegir.
  if (identity.role === 'Usuario' && identity.company_id && !identity.cargo && (await positions(identity.companyOrganizationId)).length > 0) {
    throw fail(400, 'Elige tu cargo para terminar.');
  }

  const { error } = await db.from('users').update({ full_name: fullName, onboarding_completed: true }).eq('id', identity.id);
  if (error) {
    console.error('[auth] No se pudo guardar el nombre del onboarding:', error);
    throw fail(500, 'No pudimos guardar tu nombre. Inténtalo nuevamente.');
  }

  // Best-effort: si falla, la persona ya quedó con el nombre correcto en el LMS (lo que importa); WorkOS
  // puede quedar con el nombre viejo sin que eso le impida nada.
  if (auth?.kind === 'workos' && auth.userId) {
    try {
      await workos().userManagement.updateUser({ userId: auth.userId, firstName, lastName: lastName || undefined });
    } catch (error) {
      console.error('[auth] No se pudo actualizar el nombre en WorkOS:', error);
    }
  }
}

/**
 * Guarda el cargo que la persona confirma y lo compara con el que registró la empresa al invitarla
 * (`company_roster.position_id`). Si coincide queda `confirmed` y entra normal; si no, `mismatch` y la app la manda
 * a /cargo-conflict hasta que alguien lo resuelva. Sin cargo registrado se confía en lo que dice la persona.
 *
 * El cargo elegido debe estar en el catálogo de su empresa (lo que la pantalla ya ofrece); se busca sin importar
 * mayúsculas, tildes ni espacios de más.
 */
// Al confirmar el cargo se le entrega su examen diagnóstico (si ya hay banco; si no, lo recibe cuando esté listo). No frena la respuesta.
const assignAfterCargo = (userId) => assignInBackground('cargo_confirmed', (assignment) => assignment.handleCargoChange(userId));

export async function confirmOnboardingCargo(identity, input, { db = supabase, positions = listCompanyPositions, onCargoConfirmed = assignAfterCargo } = {}) {
  const typedCargo = typeof input?.cargo === 'string' ? cleanPositionName(input.cargo) : '';
  if (!typedCargo) throw fail(400, 'El cargo es requerido.');
  if (typedCargo.length > MAX_POSITION_NAME_LENGTH) throw fail(400, `El cargo admite hasta ${MAX_POSITION_NAME_LENGTH} caracteres.`);
  if (!identity?.id || !identity.email || !identity.company_id) throw fail(400, 'Esta cuenta no tiene un perfil que completar.');
  // El onboarding es de una sola vez: con el cargo ya confirmado, cambiarlo se hace por la empresa. Si no, cualquiera
  // podía repetir esta llamada para reasignarse el examen o forzar un conflicto de cargo (y gastar el correo de aviso).
  if (identity.onboardingCompleted === true && identity.cargoStatus === 'confirmed') throw fail(409, 'Tu cargo ya está confirmado. Si necesitas cambiarlo, pídeselo a tu administrador.');

  const selected = findPosition(await positions(identity.companyOrganizationId), typedCargo);
  if (!selected) throw fail(400, 'Elige un cargo de la lista de tu empresa.');

  const { data: registered } = await db
    .from('company_roster')
    .select('position_id, position:company_positions!company_roster_position_fkey(name)')
    .eq('company_id', identity.company_id)
    .eq('email', identity.email.toLowerCase())
    .maybeSingle();
  const registeredId = registered?.position_id ?? null;

  const cargoStatus = !registeredId || registeredId === selected.id ? 'confirmed' : 'mismatch';
  const { error } = await db.from('users').update({
    position_id: cargoStatus === 'confirmed' ? selected.id : registeredId,
    selected_position_id: selected.id,
    position_status: cargoStatus,
  }).eq('id', identity.id);
  if (error) {
    console.error('[auth] No se pudo guardar el cargo del onboarding:', error);
    throw fail(500, 'No pudimos guardar tu cargo. Inténtalo nuevamente.');
  }
  if (cargoStatus === 'confirmed') onCargoConfirmed(identity.id);
  return { success: true, cargoStatus, registeredCargo: registered?.position?.name ?? null };
}
