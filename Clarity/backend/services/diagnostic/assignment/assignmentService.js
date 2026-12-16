import { randomUUID } from 'node:crypto';

import { normalizePositionKey } from '../../../utils/positionKey.js';
import { buildExamQuestions, eligibility, pickVariant } from './assignmentPolicy.js';

/**
 * Entrega automática del examen diagnóstico: cuando una persona confirma su cargo, recibe el examen de su empresa y cargo
 * (una variante del banco, con el orden mezclado). Ver DISENO_EXAMENES_AUTOMATICOS.md, secciones 5.3 y 5.4.
 *
 * Garantías:
 * - Es idempotente: pedirlo dos veces (o dos a la vez) deja un solo examen; el índice único (persona, versión) decide.
 * - Nunca bloquea el ingreso: si no hay banco todavía, la persona queda «esperando» y lo recibe cuando el banco esté listo.
 * - Nunca borra ni reemplaza por su cuenta un examen ya respondido (solo el sin responder, y solo si cambió el cargo).
 * - Cada paso deja un evento en el registro de auditoría (sin nombres ni correos).
 */
const ACTIVE_ROLES = new Set(['Usuario', 'Admin']);
const UNIQUE_VIOLATION = '23505';

/**
 * @param {{
 *   bankRepo: object, examRepo: object, audit: { record: Function },
 *   newId?: () => string, now?: () => number,
 *   requestBank?: (request: { companyId: string, positionKey: string }) => Promise<unknown>,   // pide generar el banco de un cargo que aún no tiene
 * }} deps
 */
export function createAssignmentService({ bankRepo, examRepo, audit, newId = randomUUID, now = Date.now, requestBank = null }) {
  const iso = () => new Date(now()).toISOString();

  /** El evento no debe deshacer lo ya hecho (el examen existe): si no se puede escribir, se anota y se sigue. */
  async function record(event) {
    try { await audit.record({ actorType: 'system', ...event }); } catch (error) { console.error('[assignment] No se pudo registrar el evento:', error); }
  }

  async function adminsTrainedOf(companyId) {
    const company = await bankRepo.getCompany(companyId);
    return Boolean(company?.admins_train);
  }

  async function eligibilityOf(user) {
    const adminsTrained = user?.role === 'Admin' && user.company_id ? await adminsTrainedOf(user.company_id) : false;
    return eligibility(user, { adminsTrained });
  }

  /**
   * Un cargo que aparece por primera vez no tiene banco: se pide generarlo para que la persona no espere a que Developer lo note.
   * Solo si el cargo NO tiene ningún banco (ni fallido ni retirado): un banco fallido o retirado a propósito lo decide Developer, y
   * volver a pedirlo en cada consulta gastaría la cuota de Gemini. Nunca frena la entrega: si falla (cola llena, etc.) la persona
   * sigue «preparando» y se reintenta en su próxima consulta.
   */
  async function requestMissingBank(companyId, positionKey) {
    if (!requestBank) return;
    try {
      const banks = await bankRepo.listBanks({ companyId });
      if (banks.some((bank) => bank.position_key === positionKey)) return;
      await requestBank({ companyId, positionKey });
    } catch (error) {
      console.error('[assignment] No se pudo pedir el banco del cargo nuevo:', error);
    }
  }

  /**
   * Entrega el examen a una persona si le corresponde y aún no tiene uno.
   * @returns {Promise<{ action: 'assigned'|'already_has_exam'|'not_eligible'|'held'|'preparing', [key: string]: any }>}
   */
  async function assignExam(userId, { reason = 'cargo_confirmed', correlationId = newId() } = {}) {
    const user = await bankRepo.getUser(userId);
    const check = await eligibilityOf(user);
    if (!check.ok) return { action: 'not_eligible', reason: check.reason };

    const existing = await examRepo.listExamsByUser(user.id);
    if (existing.length) return { action: 'already_has_exam' };

    // Publicación pausada para la empresa: nada se entrega hasta que Developer la reanude.
    const settings = await bankRepo.getCompanySettings(user.company_id);
    if (settings && settings.auto_publish === false) return { action: 'held' };

    const positionKey = normalizePositionKey(user.cargo);
    const bank = await bankRepo.findActiveBank({ companyId: user.company_id, positionKey });
    if (!bank) await requestMissingBank(user.company_id, positionKey);
    if (!bank || bank.status !== 'ready') return { action: 'preparing', positionKey, bankStatus: bank?.status ?? null };

    const variants = (await bankRepo.listVariants(bank.id)).filter((variant) => variant.status === 'ready');
    if (!variants.length) return { action: 'preparing', positionKey, bankStatus: bank.status };

    const delivered = await examRepo.listExamsByVariants(variants.map((variant) => variant.id));
    const counts = new Map();
    for (const exam of delivered) counts.set(exam.bank_variant_id, (counts.get(exam.bank_variant_id) ?? 0) + 1);
    const variant = pickVariant(variants, counts);

    const seed = newId();
    const rows = buildExamQuestions(await bankRepo.listBankQuestions([variant.id]), seed);
    if (!rows.length) return { action: 'preparing', positionKey, bankStatus: bank.status };

    const snapshot = bank.context_snapshot_id ? await bankRepo.getSnapshot(bank.context_snapshot_id) : null;
    const at = iso();
    let exam;
    try {
      exam = await examRepo.insertExam({
        user_id: user.id, job_title: bank.position_name, status: 'approved', version: 1, approved_at: at, assigned_at: at, created_by: null,
        source: 'auto_company', bank_variant_id: variant.id, shuffle_seed: seed, context_hash: snapshot?.context_hash ?? null,
      });
    } catch (error) {
      // Otra petición la entregó justo antes: no es un error, la persona ya tiene su examen.
      if (error?.code === UNIQUE_VIOLATION) return { action: 'already_has_exam' };
      throw error;
    }
    try {
      await examRepo.insertQuestions(rows.map((row) => ({ exam_id: exam.id, ...row })));
    } catch (error) {
      await examRepo.deleteExams([exam.id]);
      throw error;
    }

    await record({
      correlationId, companyId: user.company_id, subjectType: 'exam', subjectId: exam.id, action: 'exam_assigned',
      details: { bank_id: bank.id, variant_no: variant.variant_no, position_key: positionKey, reason, question_count: rows.length },
    });
    return { action: 'assigned', examId: exam.id, bankId: bank.id, variantNo: variant.variant_no };
  }

  /**
   * Lo que pasa cuando cambia el cargo de alguien (D8): sin examen → se le entrega el de su cargo; con un examen automático
   * sin responder de OTRO cargo → se reemplaza por el del cargo nuevo; ya respondido (o armado a mano) → no se toca y queda un
   * aviso para que Developer decida.
   */
  async function handleCargoChange(userId, { correlationId = newId() } = {}) {
    const user = await bankRepo.getUser(userId);
    const check = await eligibilityOf(user);
    if (!check.ok) return { action: 'not_eligible', reason: check.reason };

    const exams = await examRepo.listExamsByUser(user.id);
    if (!exams.length) return assignExam(user.id, { reason: 'cargo_changed', correlationId });

    const latest = exams.reduce((top, exam) => (exam.version > top.version ? exam : top));
    const previousKey = normalizePositionKey(latest.job_title);
    const newKey = normalizePositionKey(user.cargo);
    if (previousKey === newKey) return { action: 'no_change' };

    if (latest.source === 'auto_company' && !latest.completed_at) {
      await examRepo.deleteExams([latest.id]);
      await record({
        correlationId, companyId: user.company_id, subjectType: 'exam', subjectId: latest.id, action: 'exam_replaced',
        details: { previous_position_key: previousKey, position_key: newKey, reason: 'cargo_changed' },
      });
      const result = await assignExam(user.id, { reason: 'cargo_changed', correlationId });
      return { ...result, replaced: true };
    }

    await record({
      correlationId, companyId: user.company_id, subjectType: 'exam', subjectId: latest.id, action: 'cargo_changed_exam_kept',
      details: { previous_position_key: previousKey, position_key: newKey, answered: Boolean(latest.completed_at), source: latest.source ?? 'manual' },
    });
    return { action: 'kept' };
  }

  /** Personas de la empresa a las que les corresponde un examen automático (activas, con el cargo confirmado), con su cargo canónico. */
  async function candidatesOf(companyId) {
    const [users, adminsTrained] = await Promise.all([bankRepo.listCompanyUsers(companyId), adminsTrainedOf(companyId)]);
    return users
      .filter((user) => ACTIVE_ROLES.has(user.role) && eligibility({ ...user, company_id: companyId }, { adminsTrained }).ok)
      .map((user) => ({ id: user.id, positionKey: normalizePositionKey(user.cargo) }));
  }

  /**
   * Entrega el examen a quienes ya confirmaron su cargo, no tienen examen y estaban esperando (porque el banco no estaba listo o la
   * publicación estaba pausada). Se llama cuando un banco queda listo, al reanudar la publicación y como red de seguridad.
   */
  async function assignWaiting({ companyId, positionKey = null }) {
    const settings = await bankRepo.getCompanySettings(companyId);
    if (settings && settings.auto_publish === false) return { assigned: 0, preparing: 0, held: true };

    const candidates = (await candidatesOf(companyId)).filter((person) => !positionKey || person.positionKey === positionKey);
    if (!candidates.length) return { assigned: 0, preparing: 0, held: false };
    const withExam = new Set((await examRepo.listExamsByUserIds(candidates.map((person) => person.id))).map((exam) => exam.user_id));

    const result = { assigned: 0, preparing: 0, held: false };
    const correlationId = newId();
    for (const person of candidates.filter((item) => !withExam.has(item.id))) {
      const outcome = await assignExam(person.id, { reason: 'bank_ready', correlationId });
      if (outcome.action === 'assigned') result.assigned += 1;
      else if (outcome.action === 'preparing') result.preparing += 1;
    }
    return result;
  }

  /** Por cargo de una empresa: cuántas personas ya recibieron examen y cuántas están esperando. */
  async function positionCounts(companyId) {
    const candidates = await candidatesOf(companyId);
    const withExam = new Set((await examRepo.listExamsByUserIds(candidates.map((person) => person.id))).map((exam) => exam.user_id));
    const counts = new Map();
    for (const person of candidates) {
      const entry = counts.get(person.positionKey) ?? { assigned: 0, waiting: 0 };
      if (withExam.has(person.id)) entry.assigned += 1; else entry.waiting += 1;
      counts.set(person.positionKey, entry);
    }
    return counts;
  }

  /** Quién recibió qué de un banco: variante, cuándo se entregó, si lo abrió y si lo respondió con qué resultado. Solo lo ve el equipo de Clarity. */
  async function listAssignments(bankId) {
    const variants = await bankRepo.listVariants(bankId);
    const exams = await examRepo.listExamsByVariants(variants.map((variant) => variant.id));
    if (!exams.length) return [];
    const names = new Map((await bankRepo.listUserNames([...new Set(exams.map((exam) => exam.user_id))])).map((user) => [user.id, user.full_name]));
    const variantNo = new Map(variants.map((variant) => [variant.id, variant.variant_no]));
    return exams
      .sort((a, b) => Date.parse(b.assigned_at ?? 0) - Date.parse(a.assigned_at ?? 0))
      .map((exam) => ({
        examId: exam.id, personName: names.get(exam.user_id) ?? 'Persona', variantNo: variantNo.get(exam.bank_variant_id) ?? null,
        assignedAt: exam.assigned_at, firstOpenedAt: exam.first_opened_at ?? null, completedAt: exam.completed_at ?? null,
        percentage: exam.total_count ? Math.round((exam.correct_count / exam.total_count) * 100) : null,
        status: exam.completed_at ? 'completed' : exam.first_opened_at ? 'opened' : 'delivered',
      }));
  }

  return { assignExam, handleCargoChange, assignWaiting, positionCounts, listAssignments };
}
