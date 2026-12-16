import { describe, expect, it } from 'vitest';
import { approveJobTitleSkills } from '../../services/laboratoryService.js';
import { queriesOn } from '../helpers/fakes.js';

// Aprobar las competencias de un cargo se puede repetir (el diálogo "Competencias" de Por cargo lo hace cada vez que se edita).
// job_title es único: sin indicar la columna de conflicto, la segunda aprobación fallaba con "duplicate key".
describe('aprobar las competencias de un cargo', () => {
  const upsertCall = () => queriesOn('job_title_skills', 'upsert')[0].ops.find(([name]) => name === 'upsert')[1];

  it('actualiza la fila del cargo en vez de intentar insertar otra (onConflict: job_title)', async () => {
    await approveJobTitleSkills('Contador', ['s1', 's2'], 'u1').catch(() => {});
    const [row, options] = upsertCall();
    expect(options).toEqual({ onConflict: 'job_title' });
    expect(row).toMatchObject({ job_title: 'contador', skill_ids: ['s1', 's2'], approved_by: 'u1', source: 'manual' });
  });

  it('el nombre del cargo se guarda sin espacios sobrantes y en minúsculas, igual que como se busca después', async () => {
    await approveJobTitleSkills('  Jefe De LOGÍSTICA ', ['s1'], null).catch(() => {});
    expect(upsertCall()[0].job_title).toBe('jefe de logística');
    expect(upsertCall()[0].approved_by).toBeNull();
  });
});
