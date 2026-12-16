import { supabase } from '../config/supabase.js';
import { fetchAllPages } from '../utils/fetchAllPages.js';
import { statusError } from '../utils/httpErrors.js';
import { challengeDay } from './challenges/dailyChallenges.js';

/**
 * Racha de práctica (las llamitas): días seguidos en los que la persona practicó.
 *
 * Practicar es avanzar en un curso (completar un bloque o aprobar un quiz) o terminar un desafío. Un día es
 * "dorado" cuando además terminó todos los desafíos que le tocaban ese día (1 en rutina, varios en modo intensivo).
 * No hay tabla propia: los días se leen de lo que ya queda registrado (learning_block_completions,
 * learning_quiz_attempts, challenge_events y challenge_assignments), así la racha no se puede desincronizar ni inflar.
 *
 * Los días son de Colombia (America/Bogota), igual que los desafíos diarios. La racha sigue viva si la persona
 * practicó ayer: hoy todavía puede mantenerla (`at_risk`).
 *
 * La administración de la empresa ve la racha de su equipo (`team`) y el calendario de cada persona (`member`).
 */

export const STREAK_LOOKBACK_DAYS = 400;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const IN_CHUNK = 100;
const chunk = items => Array.from({ length: Math.ceil(items.length / IN_CHUNK) }, (_, index) => items.slice(index * IN_CHUNK, (index + 1) * IN_CHUNK));

/** Suma días a una fecha AAAA-MM-DD (al mediodía UTC, para no cruzar de día por la zona horaria). */
export const shiftDay = (day, delta) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
};

/**
 * Días dorados: los días en que la persona terminó todos los desafíos que le tocaban. Un desafío que ya había
 * completado antes de ese día no se le exige (no se le debió asignar).
 * @param {Array<{day: string, challenge_id: string}>} assignments - Puestos asignados.
 * @param {Array<{day: string, challenge_id: string}>} completions - Desafíos terminados y el día.
 * @param {Map<string, string>} firstDone - challenge_id → primer día en que lo completó.
 */
export function goldDaysOf(assignments, completions, firstDone = new Map()) {
  const done = new Set(completions.map(item => `${item.day}|${item.challenge_id}`));
  const byDay = new Map();
  for (const row of assignments) byDay.set(row.day, new Set([...(byDay.get(row.day) || []), row.challenge_id]));
  return [...byDay].filter(([day, ids]) => {
    const required = [...ids].filter(id => !(firstDone.get(id) && firstDone.get(id) < day));
    return required.length > 0 && required.every(id => done.has(`${day}|${id}`));
  }).map(([day]) => day).sort();
}

/**
 * La racha a partir de los días con práctica.
 * @param {string[]} days - Días AAAA-MM-DD (pueden repetirse).
 * @param {string} today - Hoy, AAAA-MM-DD.
 * @param {string[]} goldDays - Días en que terminó todos los desafíos que le tocaban.
 */
export function computeStreak(days, today, goldDays = []) {
  const practiced = new Set(days.filter(day => day <= today));
  const gold = new Set(goldDays.filter(day => practiced.has(day)));
  const practicedToday = practiced.has(today);

  let current = 0;
  for (let cursor = practicedToday ? today : shiftDay(today, -1); practiced.has(cursor); cursor = shiftDay(cursor, -1)) current += 1;

  const sorted = [...practiced].sort();
  let longest = 0;
  let run = 0;
  sorted.forEach((day, index) => {
    run = index > 0 && shiftDay(sorted[index - 1], 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
  });

  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunes
  const monday = shiftDay(today, -weekday);
  const week = WEEK_LABELS.map((label, index) => {
    const day = shiftDay(monday, index);
    return { day, label, done: practiced.has(day), gold: gold.has(day), today: day === today, future: day > today };
  });

  return {
    today, practiced_today: practicedToday, gold_today: gold.has(today), current, longest,
    at_risk: !practicedToday && current > 0,
    week, last_day: sorted.at(-1) || null,
    // Para el calendario: cada día con práctica y cuáles fueron dorados.
    days: sorted, gold_days: [...gold].sort(),
  };
}

export function createStreakService(db = supabase, { now = Date.now } = {}) {

  /**
   * Días con práctica y días dorados de varias personas de una empresa, en pocas consultas.
   * @returns {Promise<Map<string, {days: string[], gold: string[]}>>}
   */
  async function practiceOf(companyId, userIds) {
    const since = new Date(now() - STREAK_LOOKBACK_DAYS * DAY_MS).toISOString();
    const sinceDay = challengeDay(Date.parse(since));
    const result = new Map(userIds.map(id => [id, { stamps: [], assignments: [], completions: [], firstDone: new Map() }]));
    const of = id => result.get(id);

    for (const ids of chunk(userIds)) {
      const [events, assignments, progress, enrollments] = await Promise.all([
        fetchAllPages(() => db.from('challenge_events').select('id,user_id,challenge_id,created_at')
          .eq('company_id', companyId).in('user_id', ids).eq('kind', 'complete').gte('created_at', since).order('created_at').order('id')),
        fetchAllPages(() => db.from('challenge_assignments').select('user_id,day,slot,challenge_id')
          .eq('company_id', companyId).in('user_id', ids).gte('day', sinceDay).order('day').order('user_id').order('slot')),
        fetchAllPages(() => db.from('challenge_progress').select('user_id,challenge_id,completed_at')
          .eq('company_id', companyId).in('user_id', ids).order('user_id').order('challenge_id')),
        fetchAllPages(() => db.from('learning_enrollments').select('id,user_id')
          .eq('company_id', companyId).in('user_id', ids).order('id')),
      ]);

      for (const event of events) {
        const day = challengeDay(Date.parse(event.created_at));
        of(event.user_id)?.stamps.push(event.created_at);
        of(event.user_id)?.completions.push({ day, challenge_id: event.challenge_id });
        const first = of(event.user_id)?.firstDone;
        if (first && (!first.get(event.challenge_id) || day < first.get(event.challenge_id))) first.set(event.challenge_id, day);
      }
      for (const row of progress) {
        if (!row.completed_at) continue;
        const day = challengeDay(Date.parse(row.completed_at));
        const first = of(row.user_id)?.firstDone;
        if (first && (!first.get(row.challenge_id) || day < first.get(row.challenge_id))) first.set(row.challenge_id, day);
      }
      for (const row of assignments) of(row.user_id)?.assignments.push({ day: String(row.day).slice(0, 10), challenge_id: row.challenge_id });

      const owner = new Map(enrollments.map(row => [row.id, row.user_id]));
      for (const enrollmentIds of chunk(enrollments.map(row => row.id))) {
        const [blocks, quizzes] = await Promise.all([
          fetchAllPages(() => db.from('learning_block_completions').select('enrollment_id,block_id,completed_at')
            .in('enrollment_id', enrollmentIds).gte('completed_at', since).order('completed_at').order('enrollment_id').order('block_id')),
          fetchAllPages(() => db.from('learning_quiz_attempts').select('id,enrollment_id,created_at')
            .in('enrollment_id', enrollmentIds).eq('passed', true).gte('created_at', since).order('created_at').order('id')),
        ]);
        for (const row of blocks) of(owner.get(row.enrollment_id))?.stamps.push(row.completed_at);
        for (const row of quizzes) of(owner.get(row.enrollment_id))?.stamps.push(row.created_at);
      }
    }

    return new Map([...result].map(([id, data]) => [id, {
      days: data.stamps.filter(Boolean).map(stamp => challengeDay(Date.parse(stamp))),
      gold: goldDaysOf(data.assignments, data.completions, data.firstDone),
    }]));
  }

  const streakOf = practice => computeStreak(practice?.days || [], challengeDay(now()), practice?.gold || []);

  /** La racha de la persona. */
  async function read(actor) {
    return streakOf((await practiceOf(actor.company_id, [actor.id])).get(actor.id));
  }

  const requireCompanyAdmin = actor => {
    if (actor.role !== 'Admin' || !actor.company_id) throw statusError(403, 'COMPANY_DASHBOARD_FORBIDDEN', 'No tienes acceso al panel de tu empresa.');
  };

  /** La racha de cada persona de la empresa (sin el calendario: eso se pide por persona). */
  async function team(actor) {
    requireCompanyAdmin(actor);
    const users = await fetchAllPages(() => db.from('users').select('id').eq('company_id', actor.company_id).order('id'));
    const practice = await practiceOf(actor.company_id, users.map(user => user.id));
    return {
      today: challengeDay(now()),
      members: users.map(user => {
        const { current, longest, practiced_today, gold_today, at_risk, last_day } = streakOf(practice.get(user.id));
        return { user_id: user.id, current, longest, practiced_today, gold_today, at_risk, last_day };
      }),
    };
  }

  /** La racha completa (con el calendario) de una persona de la empresa. */
  async function member(actor, userId) {
    requireCompanyAdmin(actor);
    const { data: user, error } = await db.from('users').select('id').eq('id', userId).eq('company_id', actor.company_id).maybeSingle();
    if (error) throw error;
    if (!user) throw statusError(404, 'PERSON_NOT_FOUND', 'Esa persona no está en tu empresa.');
    return streakOf((await practiceOf(actor.company_id, [user.id])).get(user.id));
  }

  return { read, team, member };
}
