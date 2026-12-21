import { beforeEach, describe, expect, it } from 'vitest';
import { resetState, state } from '../helpers/fakes.js';

const { setCompanyStatus } = await import('../../services/companyAdminService.js');

beforeEach(() => resetState());

describe('cambiar el estado de una empresa (DEV-05)', () => {
  it('si la empresa no existe en el LMS no responde «ok»', async () => {
    state.tables.companies = { data: null, error: null };
    expect(await setCompanyStatus('org_fantasma', 'inactive')).toMatchObject({ ok: false });
  });

  it('con la empresa presente sí responde «ok»', async () => {
    state.tables.companies = { data: { id: 'c1' }, error: null };
    expect(await setCompanyStatus('org_1', 'inactive')).toMatchObject({ ok: true });
  });
});
