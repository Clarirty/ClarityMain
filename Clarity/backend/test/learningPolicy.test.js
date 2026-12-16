import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateLearningOpportunity, rankLearningOpportunities, matchesLearningScope } from '../services/learningPolicy.js';

const course = { id: 'communication-course', status: 'published', visibility: 'global', skill_ids: ['communication'] };
const seller = { id: 'seller-profile', company_id: 'company-a', status: 'approved', revision: 2, expected_skills: [{ skill_id: 'communication', target_score: 80 }] };
const analyst = { ...seller, id: 'analyst-profile', expected_skills: [{ skill_id: 'data', target_score: 80 }] };
const diagnostic = { id: 'attempt', user_id: 'worker-a', company_id: 'company-a', profile_id: seller.id, profile_revision: 2, completed: true, completed_at: '2026-10-19T10:00:00Z', valid_until: '2026-12-01T10:00:00Z', scores: [{ skill_id: 'communication', score: 40, sufficient_evidence: true }] };
const context = { version: 3, interested_skill_ids: ['communication'] };
const evaluate = overrides => evaluateLearningOpportunity({ course, userId: 'worker-a', companyId: 'company-a', profile: seller, diagnostic, context, asOf: Date.parse('2026-10-20T10:00:00Z'), ...overrides });

test('el mismo curso es refuerzo para el vendedor y voluntario para el analista según sus perfiles reales', () => {
  assert.equal(evaluate({}).relationship, 'reinforcement');
  const result = evaluate({ profile: analyst, diagnostic: { ...diagnostic, profile_id: analyst.id } });
  assert.equal(result.relationship, 'recommended');
  assert.equal(result.is_reinforcement, false);
  assert.equal(result.context_version, 3);
});

test('un interés personal no añade una competencia al perfil ni crea una obligación', () => {
  assert.equal(evaluate({ profile: analyst, diagnostic: null }).relationship, 'recommended');
  assert.deepEqual(analyst.expected_skills.map(skill => skill.skill_id), ['data']);
});

test('no asignar por notas aisladas, falta de evidencia o versiones de perfil distintas', () => {
  for (const changes of [{ diagnostic: null }, { diagnostic: { ...diagnostic, completed: false } }, { diagnostic: { ...diagnostic, profile_revision: 1 } }, { diagnostic: { ...diagnostic, company_id: 'another-company' } }, { diagnostic: { ...diagnostic, scores: [{ skill_id: 'communication', score: 0, sufficient_evidence: false }] } }]) {
    assert.equal(evaluate(changes).is_reinforcement, false);
  }
  assert.equal(evaluate({ profile: { ...seller, revision: undefined } }).is_reinforcement, false);
  assert.equal(evaluate({ diagnostic: { ...diagnostic, scores: [{ skill_id: 'communication', score: 0, sufficient_evidence: 'false' }] } }).is_reinforcement, false);
});

test('una competencia ya alcanzada deja de ser refuerzo y sigue siendo explorable', () => {
  const result = evaluate({ diagnostic: { ...diagnostic, scores: [{ skill_id: 'communication', score: 90, sufficient_evidence: true }] } });
  assert.equal(result.relationship, 'recommended');
  assert.equal(result.is_reinforcement, false);
});

test('el diagnóstico de un colega con el mismo perfil nunca genera una obligación propia', () => {
  const result = evaluate({ diagnostic: { ...diagnostic, user_id: 'worker-b' } });
  assert.equal(result.is_reinforcement, false);
  assert.equal(result.evidence_pending, true);
  assert.equal(result.diagnostic_id, null);
  assert.equal(evaluate({ userId: undefined }).is_reinforcement, false);
});

test('un diagnóstico vencido, sin vigencia o fechado en el futuro no genera refuerzo', () => {
  for (const changes of [{ valid_until: '2026-10-20T10:00:00Z' }, { valid_until: undefined }, { completed_at: '2026-11-01T10:00:00Z' }, { completed_at: 'invalid' }]) {
    const result = evaluate({ diagnostic: { ...diagnostic, ...changes } });
    assert.equal(result.is_reinforcement, false);
    assert.equal(result.evidence_pending, true);
  }
});

test('un curso puede cubrir refuerzo e interés al mismo tiempo sin duplicar su relación', () => {
  const result = evaluate({});
  assert.equal(result.is_reinforcement, true);
  assert.equal(result.matches_personal_goal, true);
  assert.equal(result.course_id, course.id);
});

test('cambio de cargo no borra intereses; cambiar intereses no borra las brechas del cargo', () => {
  assert.equal(evaluate({ profile: analyst }).relationship, 'recommended');
  assert.equal(evaluate({ context: { version: 4, interested_skill_ids: [] } }).relationship, 'reinforcement');
  assert.deepEqual(context.interested_skill_ids, ['communication']);
});

test('nunca sugerir borradores o cursos de otra organización aunque coincidan con el objetivo', () => {
  assert.equal(evaluate({ course: { ...course, status: 'draft' } }), null);
  assert.equal(evaluate({ course: { ...course, visibility: 'public', audience_company_ids: ['another-company'] } }), null);
});

test('no reiniciar un curso completado ni reasignarlo automáticamente por una brecha persistente', () => {
  const result = evaluate({ enrollment: { id: 'enrollment', status: 'completed' } });
  assert.equal(result.relationship, 'completed');
  assert.equal(result.enrollment_id, 'enrollment');
  assert.equal(result.is_reinforcement, false);
});

test('ordenar por necesidad e interés conserva los datos originales', () => {
  const required = evaluate({});
  const optional = evaluate({ profile: analyst, diagnostic: null });
  const items = [optional, required];
  assert.equal(rankLearningOpportunities(items)[0].relationship, 'reinforcement');
  assert.equal(items[0].relationship, 'recommended');
});

test('evidencia repetida o con valores inválidos queda pendiente sin generar refuerzo', () => {
  for (const scores of [[diagnostic.scores[0], diagnostic.scores[0]], [{ ...diagnostic.scores[0], score: -1 }], [{ ...diagnostic.scores[0], score: NaN }]]) {
    const result = evaluate({ diagnostic: { ...diagnostic, scores } });
    assert.equal(result.is_reinforcement, false);
    assert.equal(result.evidence_pending, true);
  }
});

test('un formulario personal abierto en otra cuenta u organización no autoriza una escritura', () => {
  const actor = { id: '00000000-0000-4000-8000-000000000001', company_id: '00000000-0000-4000-8000-000000000002' };
  const scope = { expected_user_id: actor.id, expected_company_id: actor.company_id };
  assert.equal(matchesLearningScope(actor, scope), true);
  assert.equal(matchesLearningScope({ ...actor, id: '00000000-0000-4000-8000-000000000003' }, scope), false);
  assert.equal(matchesLearningScope({ ...actor, company_id: actor.id }, scope), false);
  assert.equal(matchesLearningScope(actor, {}), false);
});
