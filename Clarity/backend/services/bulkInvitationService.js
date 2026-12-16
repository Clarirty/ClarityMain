import { supabase } from '../config/supabase.js';
import { getCachedOrganizations } from '../config/workos.js';
import { ExcelFileError, loadWorkbook, sanitizeFileName } from '../utils/excelWorkbook.js';
import { expireStaleInvitations, invalidateCompanyInvitations, issueInvitation, listCompanyMembers, syncMemberCargo } from './invitationService.js';
import { cleanPositionName, findPosition } from '../utils/positionKey.js';
import { findCompanyId } from './companies/companyLookup.js';
import { listCompanyPositions } from './positionService.js';

// Orden fijo de la plantilla (ver routes/employeeTemplateRoutes.js): columna
// 1 cédula, 2 nombre, 3 cargo, 4 correo. No se detecta por nombre de columna
// a propósito — es lo que pidió Clarity: un orden fijo, sin ambigüedad.
const EMAIL_COLUMN = 4;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

// Tope defensivo: un lote razonable de una sola empresa.
const MAX_EMPLOYEES = 500;
// Largo máximo de cada dato de una fila: lo que supere esto es un error de datos, no un nombre.
const MAX_CEDULA_LENGTH = 30;
const MAX_TEXT_LENGTH = 120;
// Resend tiene límites de ráfaga por segundo; mandar cientos de correos en
// paralelo de una sola vez es pedir un 429 porque sí.
const CONCURRENCY = 10;

/**
 * Lee la primera hoja del Excel con el orden fijo de la plantilla: Cédula,
 * Nombre, Cargo, Correo. Las columnas de más se ignoran.
 */
function extractEmployeeRows(workbook) {
  const worksheet = workbook.worksheets[0];
  if (!worksheet) return { rows: [], invalidRows: 0 };

  const rows = [];
  const seen = new Set();
  let invalidRows = 0;

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // encabezados

    const cell = (col) => row.getCell(col).text.trim();
    const email = cell(EMAIL_COLUMN).toLowerCase();

    // Fila vacía del todo (Excel suele traer filas de sobra al final).
    const isBlank = [1, 2, 3, EMAIL_COLUMN].every((col) => !cell(col));
    if (isBlank) return;

    const oversized = cell(1).length > MAX_CEDULA_LENGTH || cell(2).length > MAX_TEXT_LENGTH || cell(3).length > MAX_TEXT_LENGTH;
    if (!EMAIL_REGEX.test(email) || email.length > 254 || oversized || seen.has(email)) {
      invalidRows += 1;
      return;
    }
    seen.add(email);

    rows.push({ cedula: cell(1) || null, nombre: cell(2) || null, cargo: cleanPositionName(cell(3)) || null, email });
  });

  return { rows, invalidRows };
}

/** Crea la invitación en Supabase y manda el correo por Resend. Lanza con un mensaje legible si algo falla. */
async function inviteEmployee(row, { organizationId, companyId, companyName, invitedById, activeMemberEmails }) {
  if (row.cargo && !row.positionId) throw new Error(`el cargo "${row.cargo}" no está en el catálogo de la empresa`);
  // Quien ya tiene acceso (p. ej. el responsable) no se invita: solo se le asigna su cargo.
  if (activeMemberEmails.has(row.email)) {
    await syncMemberCargo(companyId, row.email, row.positionId);
    return 'updated';
  }

  const issued = await issueInvitation({
    organizationId,
    email: row.email,
    name: row.nombre,
    companyName,
    invitedById,
  });
  if (!issued.ok) {
    throw new Error(
      {
        duplicate: 'ya tiene una invitación pendiente en esta empresa',
        insert_failed: 'no se pudo crear la invitación',
        email_failed: 'no se pudo enviar el correo',
        email_in_use: 'este correo ya pertenece a una corporación proveedora u otra organización',
        check_failed: 'no se pudo verificar el correo',
      }[issued.reason]
    );
  }
}

/** Valida la empresa, lee el .xlsx y extrae las filas — compartido por preview y upload. */
async function readEmployeeWorkbook(organizationId, fileBuffer) {
  const organizations = await getCachedOrganizations();
  const company = organizations.find((org) => org.id === organizationId);
  if (!company) {
    return { error: 'No encontramos esa empresa.' };
  }

  let workbook;
  try {
    workbook = await loadWorkbook(fileBuffer);
  } catch (error) {
    if (error instanceof ExcelFileError) return { error: error.message };
    console.error('No se pudo leer el archivo de Excel:', error);
    return { error: 'No pudimos leer ese archivo. Verifica que sea un Excel válido (.xlsx).' };
  }

  const { rows, invalidRows } = extractEmployeeRows(workbook);
  if (rows.length === 0) {
    return { error: 'No encontramos filas válidas. Usa la plantilla: Cédula, Nombre, Cargo, Correo, en ese orden.' };
  }
  // Antes se descartaba en silencio lo que pasara del tope: mejor avisar.
  if (rows.length > MAX_EMPLOYEES) {
    return { error: `El archivo tiene ${rows.length} empleados válidos y el máximo por archivo es ${MAX_EMPLOYEES}. Divide la lista en varios archivos.` };
  }

  return { company, rows, invalidRows };
}

/**
 * Lee el Excel sin guardar ni invitar a nadie todavía — para que el admin
 * pueda revisar quién quedó en la lista antes de mandar las invitaciones.
 *
 * @param {string} organizationId
 * @param {Buffer} fileBuffer
 */
export async function previewEmployeeList(organizationId, fileBuffer) {
  const { error, company, rows, invalidRows } = await readEmployeeWorkbook(organizationId, fileBuffer);
  if (error) return { ok: false, error };

  const existingMembers = await listCompanyMembers(organizationId);
  const activeMemberEmails = new Set(
    existingMembers.filter((member) => member.status === 'active').map((member) => member.email.toLowerCase())
  );

  return {
    ok: true,
    data: {
      companyName: company.name,
      total: rows.length,
      invalidRows,
      rows: rows.map((row) => ({
        cedula: row.cedula,
        nombre: row.nombre,
        cargo: row.cargo,
        email: row.email,
        alreadyMember: activeMemberEmails.has(row.email),
      })),
    },
  };
}

/**
 * Sube el Excel de empleados de una empresa (plantilla: Cédula, Nombre,
 * Cargo, Correo). Guarda cada fila en `company_roster` y crea + envía una
 * invitación propia por cada correo — WorkOS solo entra en juego cuando la
 * persona acepta. El cargo tiene que estar en el catálogo de la empresa.
 *
 * @param {string} organizationId
 * @param {Buffer} fileBuffer contenido del .xlsx subido (multer, en memoria)
 * @param {string} fileName
 * @param {{ id: string }} adminUser quien sube el archivo (identidad resuelta)
 */
export async function uploadEmployeeList(organizationId, fileBuffer, fileName, adminUser) {
  const { error, company, rows, invalidRows } = await readEmployeeWorkbook(organizationId, fileBuffer);
  if (error) return { ok: false, error };

  // Libera cualquier invitación vencida antes de intentar crear las nuevas
  // (ver la nota en invitationService.js) — si no, cualquier fila del Excel
  // cuyo correo ya haya sido invitado y nunca aceptado (más de 14 días)
  // falla con "ya tiene una invitación pendiente", aunque en los hechos ya
  // venció.
  await expireStaleInvitations(organizationId);

  const companyId = await findCompanyId(organizationId);
  const positions = await listCompanyPositions(organizationId);
  for (const row of rows) row.positionId = findPosition(positions, row.cargo)?.id ?? null;

  const { error: rosterError } = await supabase.from('company_roster').upsert(
    rows.map((row) => ({
      company_id: companyId,
      email: row.email,
      national_id: row.cedula,
      full_name: row.nombre,
      position_id: row.positionId,
    })),
    { onConflict: 'company_id,email' }
  );
  if (rosterError) console.error('No se pudieron guardar los datos de los empleados:', rosterError);

  const existingMembers = await listCompanyMembers(organizationId);
  const activeMemberEmails = new Set(
    existingMembers.filter((member) => member.status === 'active').map((member) => member.email.toLowerCase())
  );

  const failures = [];
  const invited = [];
  let sent = 0;
  let updated = 0;

  for (let i = 0; i < rows.length; i += CONCURRENCY) {
    const chunk = rows.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(
      chunk.map((row) => inviteEmployee(row, { organizationId, companyId, companyName: company.name, invitedById: adminUser?.id, activeMemberEmails }))
    );
    results.forEach((result, index) => {
      if (result.status === 'fulfilled' && result.value === 'updated') {
        updated += 1;
      } else if (result.status === 'fulfilled') {
        sent += 1;
        invited.push({ email: chunk[index].email, nombre: chunk[index].nombre });
      } else {
        const reason = result.reason instanceof Error ? result.reason.message : 'error desconocido';
        failures.push({ email: chunk[index].email, reason });
      }
    });
  }

  if (invalidRows > 0) {
    failures.push({
      email: `${invalidRows} fila${invalidRows === 1 ? '' : 's'}`,
      reason: 'sin un correo válido en la columna 4 — se ignoraron.',
    });
  }

  const summary = { total: rows.length, sent, updated, failed: failures.length, failures, invited };

  const { error: batchError } = await supabase.from('invitation_batches').insert({
    company_id: companyId,
    uploaded_by: adminUser?.id ?? null,
    file_name: sanitizeFileName(fileName),
    total_count: summary.total,
    sent_count: summary.sent,
    failed_count: summary.failed,
    failures: summary.failures,
  });
  if (batchError) console.error('No se pudo guardar el historial de la carga masiva:', batchError);

  invalidateCompanyInvitations(organizationId);
  return { ok: true, data: summary };
}
