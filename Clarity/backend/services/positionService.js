import { ExcelFileError, loadWorkbook } from '../utils/excelWorkbook.js';

import { supabase } from '../config/supabase.js';
import { MAX_POSITION_NAME_LENGTH, cleanPositionName, findPosition, normalizePositionKey } from '../utils/positionKey.js';
import { findCompanyId } from './companies/companyLookup.js';

export { MAX_POSITION_NAME_LENGTH };

/**
 * Catálogo de cargos por empresa — lo administra el equipo de Clarity
 * (Developer), no la empresa cliente ni el empleado. De acá elige el admin
 * al invitar (InviteUserForm) y el empleado al confirmar en /onboarding; la
 * comparación entre ambos es lo que dispara `position_status: 'mismatch'`.
 */
export async function listCompanyPositions(organizationId, { db = supabase } = {}) {
  const { data, error } = await db
    .from('company_positions')
    .select('id, name, companies!inner(workos_organization_id)')
    .eq('companies.workos_organization_id', organizationId)
    .order('name');

  if (error) {
    console.error('No se pudieron leer los cargos de la empresa:', error);
    return [];
  }
  return data.map(({ id, name }) => ({ id, name }));
}

const DUPLICATE_MESSAGE = 'Ese cargo ya está en la lista de esta empresa.';
const COMPANY_MISSING_MESSAGE = 'La empresa ya no está disponible.';

export async function createCompanyPosition(organizationId, name, { db = supabase } = {}) {
  const trimmed = cleanPositionName(name);

  // El índice único de la tabla solo distingue mayúsculas: "Analista" y "Análista" pasarían los dos.
  // Se compara por la clave canónica (sin tildes ni espacios de más) antes de insertar.
  const existing = await listCompanyPositions(organizationId, { db });
  if (findPosition(existing, trimmed)) return { ok: false, error: DUPLICATE_MESSAGE };

  const companyId = await findCompanyId(organizationId, db);
  if (!companyId) return { ok: false, error: COMPANY_MISSING_MESSAGE };
  const { data, error } = await db
    .from('company_positions')
    .insert({ company_id: companyId, name: trimmed })
    .select('id, name')
    .single();

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: DUPLICATE_MESSAGE };
    }
    console.error('No se pudo crear el cargo:', error);
    return { ok: false, error: 'No pudimos crear el cargo. Inténtalo nuevamente.' };
  }
  return { ok: true, data };
}

/**
 * Carga masiva del catálogo desde un Excel — un cargo por fila, en la
 * primera columna (con o sin encabezado). Pensado para cuando el catálogo
 * real de la empresa ya existe en un archivo y no tiene sentido tipearlo
 * cargo por cargo — mismo criterio que la carga masiva de empleados
 * (ver bulkInvitationService.js), pero sin el paso de "revisar antes de
 * confirmar": acá no se manda ningún correo ni se crea ningún acceso, así
 * que no hay nada irreversible que previsualizar primero.
 */
const MAX_POSITIONS_PER_UPLOAD = 500;

export async function uploadCompanyPositions(organizationId, fileBuffer, { db = supabase } = {}) {
  let workbook;
  try {
    workbook = await loadWorkbook(fileBuffer);
  } catch (error) {
    if (error instanceof ExcelFileError) return { ok: false, error: error.message };
    console.error('No se pudo leer el archivo de cargos:', error);
    return { ok: false, error: 'No pudimos leer ese archivo. Verifica que sea un Excel válido (.xlsx).' };
  }

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    return { ok: false, error: 'El archivo no tiene ninguna hoja.' };
  }

  const names = [];
  worksheet.eachRow((row, rowNumber) => {
    const text = cleanPositionName(row.getCell(1).text);
    if (!text) return;
    // Encabezado típico ("Cargo", "Cargos", "Nombre del cargo") en la
    // primera fila: se ignora en vez de crearlo como si fuera un cargo real.
    if (rowNumber === 1 && /^cargo/i.test(text)) return;
    names.push(text);
  });

  // Por clave canónica (sin mayúsculas ni tildes), que es más estricta que el índice único de la tabla
  // (`lower(name)`): así "Analista", "analista" y "Análista" cuentan como un solo cargo.
  // Si el archivo trae varias escrituras del mismo cargo se conserva la primera.
  const uniqueByKey = new Map();
  for (const name of names) {
    const key = normalizePositionKey(name);
    if (!uniqueByKey.has(key)) uniqueByKey.set(key, name);
  }
  const uniqueNames = [...uniqueByKey.values()];
  if (uniqueNames.length === 0) {
    return { ok: false, error: 'No encontramos ningún cargo en el archivo. Un nombre por fila, en la primera columna.' };
  }
  const tooLong = uniqueNames.find((name) => name.length > MAX_POSITION_NAME_LENGTH);
  if (tooLong) {
    return { ok: false, error: `Hay un cargo de más de ${MAX_POSITION_NAME_LENGTH} caracteres ("${tooLong.slice(0, 40)}…"). Revisa el archivo.` };
  }
  if (uniqueNames.length > MAX_POSITIONS_PER_UPLOAD) {
    return { ok: false, error: `El archivo tiene más de ${MAX_POSITIONS_PER_UPLOAD} cargos distintos. Divide la lista en varios archivos.` };
  }

  const existing = await listCompanyPositions(organizationId, { db });
  const existingKeys = new Set(existing.map((p) => normalizePositionKey(p.name)));
  const toCreate = uniqueNames.filter((n) => !existingKeys.has(normalizePositionKey(n)));

  if (toCreate.length === 0) {
    return { ok: true, data: { created: 0, skipped: uniqueNames.length } };
  }

  const companyId = await findCompanyId(organizationId, db);
  if (!companyId) return { ok: false, error: COMPANY_MISSING_MESSAGE };
  const { error } = await db
    .from('company_positions')
    .insert(toCreate.map((name) => ({ company_id: companyId, name })));

  if (error) {
    console.error('No se pudieron crear los cargos del Excel:', error);
    return { ok: false, error: 'No pudimos crear los cargos. Inténtalo nuevamente.' };
  }

  return { ok: true, data: { created: toCreate.length, skipped: uniqueNames.length - toCreate.length } };
}

export async function deleteCompanyPosition(positionId, organizationId) {
  const companyId = await findCompanyId(organizationId);
  if (!companyId) return { ok: false, error: COMPANY_MISSING_MESSAGE };
  const { error } = await supabase
    .from('company_positions')
    .delete()
    .eq('id', positionId)
    .eq('company_id', companyId);
  if (error) {
    // 23503: todavía hay personas con este cargo (script 0001). No es un fallo: hay que reasignarlas primero.
    if (error.code === '23503') return { ok: false, status: 409, error: 'Hay personas con este cargo. Cámbiales el cargo antes de eliminarlo.' };
    console.error('No se pudo eliminar el cargo:', error);
    return { ok: false, error: 'No pudimos eliminar el cargo. Inténtalo nuevamente.' };
  }
  return { ok: true, data: undefined };
}
