import { supabase } from '../config/supabase.js';
import { getCachedOrganizations } from '../config/workos.js';
import { ExcelFileError, loadWorkbook, sanitizeFileName } from '../utils/excelWorkbook.js';
import { expireStaleInvitations, invalidateCompanyInvitations, issueInvitation, listCompanyMembers, syncMemberCargo } from './invitationService.js';
import { MAX_POSITION_NAME_LENGTH, cleanPositionName, findPosition } from '../utils/positionKey.js';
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
// Mismos topes que el formulario individual y que company_roster (cédula 40, nombre 200); el cargo, el del catálogo.
const MAX_CEDULA_LENGTH = 40;
const MAX_NAME_LENGTH = 200;
const MAX_CARGO_LENGTH = MAX_POSITION_NAME_LENGTH;
// Cuántas filas descartadas se detallan una por una en el resumen; el resto se cuenta aparte.
const MAX_INVALID_DETAILS = 50;
// Resend tiene límites de ráfaga por segundo; mandar cientos de correos en
// paralelo de una sola vez es pedir un 429 porque sí.
const CONCURRENCY = 10;

/**
 * Lee la primera hoja del Excel con el orden fijo de la plantilla: Cédula,
 * Nombre, Cargo, Correo. Las columnas de más se ignoran.
 */
function extractEmployeeRows(workbook) {
  const worksheet = workbook.worksheets[0];
  if (!worksheet) return { rows: [], invalidRows: 0, invalid: [] };

  const rows = [];
  const seen = new Map();
  const invalid = [];

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // encabezados

    const cell = (col) => row.getCell(col).text.trim();
    const email = cell(EMAIL_COLUMN).toLowerCase();

    // Fila vacía del todo (Excel suele traer filas de sobra al final).
    const isBlank = [1, 2, 3, EMAIL_COLUMN].every((col) => !cell(col));
    if (isBlank) return;

    // Cada fila descartada lleva su propio motivo: antes todas se contaban como "sin un correo válido".
    let reason = null;
    if (!EMAIL_REGEX.test(email) || email.length > 254) reason = 'el correo no es válido';
    else if (seen.has(email)) reason = `el correo está repetido (ya aparece en la fila ${seen.get(email)})`;
    else if (cell(1).length > MAX_CEDULA_LENGTH) reason = `la cédula supera ${MAX_CEDULA_LENGTH} caracteres`;
    else if (cell(2).length > MAX_NAME_LENGTH) reason = `el nombre supera ${MAX_NAME_LENGTH} caracteres`;
    else if (cleanPositionName(cell(3)).length > MAX_CARGO_LENGTH) reason = `el cargo supera ${MAX_CARGO_LENGTH} caracteres`;
    else if (!cleanPositionName(cell(3))) reason = 'falta el cargo';
    if (reason) {
      invalid.push({ row: rowNumber, email: email || null, reason });
      return;
    }
    seen.set(email, rowNumber);

    rows.push({ cedula: cell(1) || null, nombre: cell(2) || null, cargo: cleanPositionName(cell(3)) || null, email });
  });

  return { rows, invalidRows: invalid.length, invalid };
}

/**
 * Guarda la fila en la nómina SOLO si su invitación (o actualización) salió bien, y sin pisar el cargo que ya tenía la
 * persona cuando el archivo no lo trae. Antes todas las filas se guardaban antes de invitar: las que fallaban quedaban en
 * la nómina igual, y un cargo ausente reemplazaba el existente por null.
 */
async function saveRosterRow(companyId, row) {
  const { error } = await supabase.from('company_roster').upsert(
    { company_id: companyId, email: row.email, national_id: row.cedula, full_name: row.nombre, ...(row.positionId ? { position_id: row.positionId } : {}) },
    { onConflict: 'company_id,email' }
  );
  if (error) console.error('No se pudieron guardar los datos del empleado:', error);
}

/** Crea la invitación en Supabase y manda el correo por Resend. Lanza con un mensaje legible si algo falla. */
async function inviteEmployee(row, { organizationId, companyId, companyName, invitedById, activeMemberEmails }) {
  if (!row.cargo) throw new Error('falta el cargo');
  if (!row.positionId) throw new Error(`el cargo "${row.cargo}" no está en el catálogo de la empresa`);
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

  const { rows, invalidRows, invalid } = extractEmployeeRows(workbook);
  if (rows.length === 0) {
    return { error: 'No encontramos filas válidas. Usa la plantilla: Cédula, Nombre, Cargo, Correo, en ese orden.' };
  }
  // Antes se descartaba en silencio lo que pasara del tope: mejor avisar.
  if (rows.length > MAX_EMPLOYEES) {
    return { error: `El archivo tiene ${rows.length} empleados válidos y el máximo por archivo es ${MAX_EMPLOYEES}. Divide la lista en varios archivos.` };
  }

  return { company, rows, invalidRows, invalid };
}

/**
 * Lee el Excel sin guardar ni invitar a nadie todavía — para que el admin
 * pueda revisar quién quedó en la lista antes de mandar las invitaciones.
 *
 * @param {string} organizationId
 * @param {Buffer} fileBuffer
 */
export async function previewEmployeeList(organizationId, fileBuffer) {
  const { error, company, rows, invalidRows, invalid } = await readEmployeeWorkbook(organizationId, fileBuffer);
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
      invalid: invalid.slice(0, MAX_INVALID_DETAILS),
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
  const { error, company, rows, invalid } = await readEmployeeWorkbook(organizationId, fileBuffer);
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
      chunk.map((row) => inviteEmployee(row, { organizationId, companyId, companyName: company.name, invitedById: adminUser?.id, activeMemberEmails }).then(async (outcome) => { await saveRosterRow(companyId, row); return outcome; }))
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

  const failedInvitations = failures.length;
  // Las filas descartadas, una por una (con su número de fila de Excel y su motivo); si son muchas, el resto se cuenta.
  for (const item of invalid.slice(0, MAX_INVALID_DETAILS)) failures.push({ email: item.email ?? `Fila ${item.row}`, reason: `fila ${item.row}: ${item.reason}` });
  if (invalid.length > MAX_INVALID_DETAILS) failures.push({ email: `${invalid.length - MAX_INVALID_DETAILS} filas más`, reason: 'también se ignoraron por datos inválidos.' });

  // `failed` cuenta filas (no entradas del detalle): invitaciones que fallaron más filas descartadas.
  const summary = { total: rows.length, sent, updated, failed: failedInvitations + invalid.length, failures, invited };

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
