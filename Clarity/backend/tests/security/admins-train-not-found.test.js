import { beforeEach, describe, expect, it } from 'vitest';
import { resetState, state } from '../helpers/fakes.js';

const { setAdminsTrain } = await import('../../services/companyAdminService.js');

beforeEach(() => resetState());

describe('activar «admins se capacitan» en una empresa (DEV-08)', () => {
  it('si la empresa no existe en el LMS no responde «ok»', async () => {
    state.tables.companies = { data: null, error: null };
    expect(await setAdminsTrain('org_fantasma', true)).toMatchObject({ ok: false });
  });
  it('con la empresa presente sí responde «ok»', async () => {
    state.tables.companies = { data: { id: 'c1' }, error: null };
    expect(await setAdminsTrain('org_1', true)).toMatchObject({ ok: true });
  });
});
