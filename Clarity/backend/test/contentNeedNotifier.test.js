import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOGO_CID } from '../services/email/emailLayout.js';
import { notifyContentNeed } from '../services/contentNeedNotifier.js';

const need = { company_id: 'c1', user_id: 'u1', skill_id: 's1', source: 'diagnostic', reason: 'Resultado diagnóstico: 1/3' };
const names = { skills: { s1: { name: 'Excel Básico' } }, companies: { c1: { name: 'Acme' } } };

const fakeDb = () => ({
  from: table => ({ select: () => ({ eq: (_column, id) => ({ maybeSingle: async () => ({ data: names[table]?.[id] ?? null, error: null }) }) }) }),
});
const fakeResend = (result = { data: { id: 'e1' }, error: null }) => {
  const sent = [];
  return { sent, emails: { send: async payload => { sent.push(payload); return result; } } };
};
const env = { RESEND_FROM_EMAIL: 'Clarity <noreply@claritylearning.co>', CLARITY_NOTIFICATIONS_EMAIL: 'devs@clarity.co', APP_URL: 'https://app.test' };

test('avisa al correo de Developer con la competencia y la empresa por su nombre y el enlace a la cola', async () => {
  const resend = fakeResend();
  await notifyContentNeed(need, { db: fakeDb(), resend, env });
  const [payload] = resend.sent;
  assert.deepEqual(payload.to, ['devs@clarity.co']);
  assert.equal(payload.from, env.RESEND_FROM_EMAIL);
  assert.equal(payload.subject, 'Falta un curso: Excel Básico');
  assert.match(payload.html, /Acme/);
  assert.match(payload.html, /href="https:\/\/app\.test\/developer\/cursos"/);
  assert.equal(payload.attachments[0].contentId, LOGO_CID);
});

test('sin CLARITY_NOTIFICATIONS_EMAIL no envía nada y no falla (la necesidad igual queda en la cola)', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const resend = fakeResend();
  await notifyContentNeed(need, { db: fakeDb(), resend, env: { ...env, CLARITY_NOTIFICATIONS_EMAIL: '' } });
  assert.equal(resend.sent.length, 0);
  assert.match(warn.mock.calls[0].arguments.join(' '), /CLARITY_NOTIFICATIONS_EMAIL/);
});

test('si Resend rechaza el envío el error se propaga para que quien llama lo registre', async () => {
  const resend = fakeResend({ data: null, error: { message: 'dominio no verificado' } });
  await assert.rejects(notifyContentNeed(need, { db: fakeDb(), resend, env }), /dominio no verificado/);
});

test('si no encuentra los nombres usa textos genéricos en vez de fallar', async () => {
  const resend = fakeResend();
  await notifyContentNeed({ ...need, skill_id: 'desconocida', company_id: 'otra' }, { db: fakeDb(), resend, env });
  assert.equal(resend.sent[0].subject, 'Falta un curso: Competencia');
});
