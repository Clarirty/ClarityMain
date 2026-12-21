import { describe, expect, it, vi } from 'vitest';
import { state } from '../helpers/fakes.js';

// El correo nunca responde: si la operación lo esperara, la prueba se quedaría colgada.
const emails = vi.hoisted(() => ({
  notifyCourseDecision: vi.fn(() => new Promise(() => {})),
  notifyCourseSubmitted: vi.fn(() => new Promise(() => {})),
}));
vi.mock('../../services/courseReviewEmailService.js', () => emails);

const { decideCourse } = await import('../../services/courseReviewService.js');
const { submitProviderCourseForReview } = await import('../../services/providerCourseService.js');
const { inBackground } = await import('../../utils/background.js');

const settled = (promise) => Promise.race([promise.then(() => 'terminó'), new Promise((resolve) => setTimeout(() => resolve('colgada'), 1500))]);

describe('operaciones que ya no esperan al correo', () => {
  it('decidir un curso termina aunque el correo al proveedor nunca responda, y el correo sí se lanza', async () => {
    state.tables.courses = { data: { id: 'c1', title: 'Curso', review_status: 'in_review', review_claimed_by: null, creator: { email: 'prof@provider.test' } }, error: null };
    const outcome = await settled(decideCourse({ id: 'dev', name: 'Revisor' }, 'c1', 'approved', null));
    expect(outcome).toBe('terminó');
    await vi.waitFor(() => expect(emails.notifyCourseDecision).toHaveBeenCalledWith(expect.objectContaining({ to: 'prof@provider.test', decision: 'approved' })));
  });

  it('enviar un curso a revisión termina aunque el aviso a Clarity nunca responda, y el aviso sí se lanza', async () => {
    state.tables.courses = { data: { id: 'c1', title: 'Curso', provider_id: 'p1', created_by: 'u_a', review_status: 'draft', content_blocks: [{ id: 'b1', type: 'rich_text', data: { text: '<p>Hola</p>' } }], due_days: 30 }, error: null };
    state.tables.course_catalog = state.tables.courses;
    state.tables.providers = { data: { name: 'Corporación Uno' }, error: null };
    const scope = { providerId: 'p1', providerRole: 'owner', lmsUserId: 'u_a' };
    const outcome = await settled(submitProviderCourseForReview(scope, 'c1', { id: 'user_a', name: 'Ana' }));
    expect(outcome).toBe('terminó');
    await vi.waitFor(() => expect(emails.notifyCourseSubmitted).toHaveBeenCalledWith(expect.objectContaining({ courseTitle: 'Curso', providerName: 'Corporación Uno', submittedBy: 'Ana' })));
  });

  it('un curso sin plazo no se envía a revisión', async () => {
    state.tables.course_catalog = { data: { id: 'c2', title: 'Curso', provider_id: 'p1', created_by: 'u_a', review_status: 'draft', content_blocks: [{ id: 'b1', type: 'rich_text', data: { text: '<p>Hola</p>' } }], due_days: null }, error: null };
    const scope = { providerId: 'p1', providerRole: 'owner', lmsUserId: 'u_a' };
    await expect(submitProviderCourseForReview(scope, 'c2', { id: 'user_a', name: 'Ana' })).rejects.toMatchObject({ status: 400, message: expect.stringContaining('plazo') });
  });

  it('inBackground lanza la tarea de inmediato, no espera su resultado y registra los fallos sin romper a quien la lanzó', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const started = vi.fn();
    inBackground('prueba', () => { started(); return new Promise(() => {}); });
    expect(started).toHaveBeenCalledTimes(1);
    inBackground('prueba', async () => { throw new Error('Resend caído'); });
    inBackground('prueba', () => { throw new Error('falla síncrona'); });
    await vi.waitFor(() => expect(log).toHaveBeenCalledTimes(2));
    log.mockRestore();
  });
});
