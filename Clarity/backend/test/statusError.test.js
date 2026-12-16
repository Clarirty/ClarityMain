import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusError } from '../utils/httpErrors.js';

test('statusError arma un error con su código HTTP, un código estable y el mensaje para la persona', () => {
  const error = statusError(409, 'QUIZ_NOT_PASSED', 'Aprueba la evaluación.');
  assert.ok(error instanceof Error);
  assert.equal(error.status, 409);
  assert.equal(error.code, 'QUIZ_NOT_PASSED');
  assert.equal(error.message, 'Aprueba la evaluación.');
});

test('las políticas de cursos usan ese mismo error para sus rechazos', async () => {
  const { validatePublication } = await import('../services/coursePolicy.js');
  assert.throws(() => validatePublication({ role: 'Admin', company_id: 'c1' }, { status: 'published', visibility: 'global', audience_company_ids: [], content_blocks: [] }), { status: 403, code: 'GLOBAL_REQUIRES_DEVELOPER' });
});
