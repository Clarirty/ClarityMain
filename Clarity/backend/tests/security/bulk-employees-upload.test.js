import ExcelJS from 'exceljs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rosterWrites = [];
const issued = [];
let failIssueFor = new Set();

vi.mock('../../config/supabase.js', () => ({
  supabase: {
    from: (table) => ({
      upsert: async (values) => { if (table === 'company_roster') rosterWrites.push(values); return { error: null }; },
      insert: async () => ({ error: null }),
    }),
  },
}));
vi.mock('../../config/workos.js', () => ({ getCachedOrganizations: async () => [{ id: 'org_1', name: 'Acme' }] }));
vi.mock('../../services/companies/companyLookup.js', () => ({ findCompanyId: async () => 'company-1' }));
vi.mock('../../services/positionService.js', () => ({ listCompanyPositions: async () => [{ id: 'pos-contador', name: 'Contador' }, { id: 'pos-analista', name: 'Analista' }] }));
vi.mock('../../services/invitationService.js', () => ({
  expireStaleInvitations: async () => {},
  invalidateCompanyInvitations: () => {},
  listCompanyMembers: async () => [{ email: 'miembro@x.co', status: 'active' }],
  syncMemberCargo: async () => {},
  issueInvitation: async ({ email }) => { issued.push(email); return failIssueFor.has(email) ? { ok: false, reason: 'duplicate' } : { ok: true }; },
}));

const { uploadEmployeeList, previewEmployeeList } = await import('../../services/bulkInvitationService.js');

async function excel(rows) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Empleados');
  sheet.addRow(['Cédula', 'Nombre', 'Cargo', 'Correo']);
  rows.forEach((row) => sheet.addRow(row));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe('carga de empleados por Excel', () => {
  beforeEach(() => { rosterWrites.length = 0; issued.length = 0; failIssueFor = new Set(); vi.spyOn(console, 'error').mockImplementation(() => {}); });

  it('cada fila descartada se explica con su propio motivo y número de fila', async () => {
    const file = await excel([
      ['1', 'Ana', 'Contador', 'ana@x.co'],
      ['2', 'Bea', 'Contador', 'ana@x.co'],
      ['3', 'Cris', 'Contador', 'no-es-correo'],
      ['4', 'Dan', '', 'dan@x.co'],
      ['5'.repeat(41), 'Eva', 'Contador', 'eva@x.co'],
    ]);
    const { data } = await uploadEmployeeList('org_1', file, 'e.xlsx', { id: 'admin' });
    expect(data.sent).toBe(1);
    const reasons = data.failures.map((failure) => failure.reason).join(' | ');
    expect(reasons).toMatch(/fila 3: el correo está repetido \(ya aparece en la fila 2\)/);
    expect(reasons).toMatch(/fila 4: el correo no es válido/);
    expect(reasons).toMatch(/fila 5: falta el cargo/);
    expect(reasons).toMatch(/fila 6: la cédula supera 40 caracteres/);
    expect(data.failed).toBe(4);
  });

  it('solo las filas que se invitaron bien llegan a la nómina; las que fallan no', async () => {
    failIssueFor = new Set(['falla@x.co']);
    const file = await excel([
      ['1', 'Ana', 'Contador', 'ana@x.co'],
      ['2', 'Fer', 'Contador', 'falla@x.co'],
    ]);
    const { data } = await uploadEmployeeList('org_1', file, 'e.xlsx', { id: 'admin' });
    expect(data.sent).toBe(1);
    expect(data.failed).toBe(1);
    expect(rosterWrites.map((write) => write.email)).toEqual(['ana@x.co']);
  });

  it('un cargo que no está en el catálogo no se guarda en la nómina ni pisa el que tenía', async () => {
    const file = await excel([['1', 'Ana', 'Inventado', 'ana@x.co']]);
    const { data } = await uploadEmployeeList('org_1', file, 'e.xlsx', { id: 'admin' });
    expect(data.failures[0].reason).toMatch(/no está en el catálogo/);
    expect(rosterWrites).toHaveLength(0);
  });

  it('la vista previa trae el detalle de las filas descartadas', async () => {
    const file = await excel([['1', 'Ana', 'Contador', 'ana@x.co'], ['2', 'Bea', 'Contador', 'malo']]);
    const { data } = await previewEmployeeList('org_1', file);
    expect(data.invalidRows).toBe(1);
    expect(data.invalid[0]).toMatchObject({ row: 3, reason: 'el correo no es válido' });
  });
});
