import test from 'node:test';
import assert from 'node:assert/strict';
import { createCourseManagementService } from '../services/courseManagementService.js';

const COMPANY = '11111111-1111-4111-8111-111111111111';
const USER = '22222222-2222-4222-8222-222222222222';
const GROUP = '33333333-3333-4333-8333-333333333333';
const admin = { id: 'a1', role: 'Admin', company_id: COMPANY };

function fakeDb(course) {
  return {
    from(table) {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: table === 'course_catalog' ? course : null, error: null }),
        then: resolve => resolve({ data: table === 'course_recipients' ? [{ user_id: USER, group_id: null }, { user_id: null, group_id: GROUP }] : [], error: null }),
      };
      return chain;
    },
  };
}

test('al volver a guardar un curso no listado para cambiar su estado se conservan sus destinatarios', async () => {
  const course = { id: 'c1', owner_company_id: COMPANY, unlisted: true, status: 'published', visibility: 'public', audience_company_ids: [] };
  const service = createCourseManagementService(fakeDb(course));
  const previous = await service.readForResave(admin, 'c1');
  assert.deepEqual(previous.recipient_user_ids, [USER]);
  assert.deepEqual(previous.recipient_group_ids, [GROUP]);
});

test('un curso que no es no listado no trae destinatarios', async () => {
  const course = { id: 'c1', owner_company_id: COMPANY, unlisted: false, status: 'published', visibility: 'public', audience_company_ids: [] };
  const previous = await createCourseManagementService(fakeDb(course)).readForResave(admin, 'c1');
  assert.equal('recipient_user_ids' in previous, false);
});

test('sin permiso para gestionar el curso responde 404 como antes', async () => {
  const course = { id: 'c1', owner_company_id: '99999999-9999-4999-8999-999999999999', unlisted: true, status: 'published', visibility: 'public', audience_company_ids: [] };
  await assert.rejects(createCourseManagementService(fakeDb(course)).readForResave(admin, 'c1'), { status: 404 });
});
