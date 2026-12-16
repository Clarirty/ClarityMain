import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetState, state } from '../helpers/fakes.js';

vi.mock('../../services/courseReviewEmailService.js', () => ({ notifyCourseDecision: vi.fn(async () => {}), notifyCourseSubmitted: vi.fn(async () => {}) }));

const { decideCourse } = await import('../../services/courseReviewService.js');
const { updateCourseStatus } = await import('../../services/courses/courseStatus.js');

const inReview = { id: 'c1', title: 'Curso', review_status: 'in_review', review_claimed_by: null, created_by_workos_id: null, provider_id: 'p1' };
const fulfills = () => (state.rpcCalls ?? []).filter((call) => call.name === 'fulfill_learning_content_needs');

beforeEach(() => { resetState(); state.tables.courses = { data: inReview, error: null }; });

describe('publicar un curso de proveedor cumple las necesidades que esperaban su contenido', () => {
  it('al aprobarlo se buscan las necesidades abiertas de ese curso', async () => {
    await decideCourse({ id: 'dev', name: 'Revisor' }, 'c1', 'approved', null);
    expect(fulfills().map((call) => call.args)).toEqual([{ p_course_id: 'c1' }]);
  });

  it('al rechazarlo no se cumple nada: el curso no se publica', async () => {
    await decideCourse({ id: 'dev', name: 'Revisor' }, 'c1', 'rejected', 'Falta contenido');
    expect(fulfills()).toHaveLength(0);
  });

  it('si cumplir las necesidades falla, la aprobación igual se mantiene', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    state.tables['rpc:fulfill_learning_content_needs'] = { data: null, error: new Error('rpc caído') };
    await expect(decideCourse({ id: 'dev', name: 'Revisor' }, 'c1', 'approved', null)).resolves.toMatchObject({ id: 'c1' });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('publicar a mano un curso de proveedor ya aprobado también las cumple; pasarlo a otro estado no', async () => {
    state.tables.courses = { data: { ...inReview, review_status: 'approved' }, error: null };
    await updateCourseStatus('c1', 'published');
    expect(fulfills()).toHaveLength(1);
    await updateCourseStatus('c1', 'archived');
    expect(fulfills()).toHaveLength(1);
  });
});
