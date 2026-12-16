import { createLearningProgressService } from '../../services/learningProgressService.js';

// Base falsa y servicio armado para las pruebas del avance de los cursos.
export const actor = { id: 'u1', company_id: 'acme' };
export const T0 = Date.parse('2026-06-01T10:00:00Z');
export const words = count => `<p>${Array.from({ length: count }, () => 'palabra').join(' ')}</p>`;

// 200 palabras = 1 minuto de lectura: se exigen 15 s. El video exige 20 s. El quiz se completa aprobándolo.
export const course = {
  content_blocks: [
    { id: 'b1', order: 1, type: 'rich_text', data: { text: words(200) } },
    { id: 'b2', order: 2, type: 'video', data: { url: 'https://cdn.test/v.mp4' } },
    { id: 'q1', order: 3, type: 'quiz', data: { questions: [
      { question: 'Uno', options: ['a', 'b', 'c'], correctIndex: 1 },
      { question: 'Dos', options: ['a', 'b'], correctIndex: 0 },
    ] } },
  ],
};

export function fakeDb({ enrollment = {}, missingTable = false } = {}) {
  const state = {
    completions: [],
    attempts: [],
    attemptRpcs: [],
    directInserts: 0,
    rpc: [],
    enrollmentSelects: [],
    courseReads: 0,
    now: () => T0,
    enrollment: {
      id: 'e1', user_id: 'u1', company_id: 'acme', course_id: 'c1', status: 'in_progress', created_at: new Date(T0).toISOString(),
      progress: { completed_block_ids: [], last_block_id: null }, courses: course, ...enrollment,
    },
  };
  const missing = { code: '42P01', message: 'relation does not exist' };
  return {
    state,
    rpc: async (name, args) => {
      if (name === 'record_learning_quiz_attempt') {
        // Como la función de la base: cuenta y registra en un solo paso.
        state.attemptRpcs.push(args);
        const since = ms => state.now() - ms;
        const recent = state.attempts.filter(item => item.block_id === args.p_block_id && Date.parse(item.created_at) >= since(86_400_000));
        if (recent.filter(item => Date.parse(item.created_at) >= since(3_600_000)).length >= args.p_max_per_hour) return { data: 'HOUR_LIMIT', error: null };
        if (recent.length >= args.p_max_per_day) return { data: 'DAY_LIMIT', error: null };
        state.attempts.push({ enrollment_id: args.p_enrollment_id, block_id: args.p_block_id, answers: args.p_answers, correct_count: args.p_correct, total_count: args.p_total, passed: args.p_passed, created_at: new Date(state.now()).toISOString() });
        return { data: 'OK', error: null };
      }
      state.rpc.push(args);
      state.enrollment.progress = args.p_progress;
      if (args.p_complete) state.enrollment.status = 'completed';
      return { data: { id: 'e1', status: state.enrollment.status, progress: args.p_progress }, error: null };
    },
    from(table) {
      const filters = [];
      let head = false;
      let max = Infinity;
      let asked = '';
      const matchRow = row => filters.every(([kind, column, value]) => (kind === 'eq' ? row[column] === value : row[column] >= value));
      const rowsOf = () => (table === 'learning_block_completions' ? state.completions : table === 'learning_quiz_attempts' ? state.attempts : [state.enrollment]);
      const query = {
        select: (columns, options = {}) => { asked = columns; head = Boolean(options.head); return query; },
        eq: (column, value) => { filters.push(['eq', column, value]); return query; },
        gte: (column, value) => { filters.push(['gte', column, value]); return query; },
        limit: value => { max = value; return query; },
        maybeSingle: async () => {
          // Los bloques del curso se piden aparte de la inscripción (y se guardan un minuto): se cuentan las lecturas.
          if (table === 'courses') { state.courseReads += 1; return { data: { content_blocks: state.enrollment.courses.content_blocks }, error: null }; }
          if (missingTable && table === 'learning_enrollments') return { data: null, error: { code: 'PGRST200', message: 'no relationship' } };
          const owns = table !== 'learning_enrollments' || filters.every(([, column, value]) => state.enrollment[column] === value);
          if (table === 'learning_enrollments') state.enrollmentSelects.push(asked);
          // Los bloques completados vienen dentro de la inscripción (una sola consulta), como en la API real.
          const embedded = { ...state.enrollment, learning_block_completions: state.completions.map(({ block_id, completed_at }) => ({ block_id, completed_at })) };
          return { data: owns ? embedded : null, error: null };
        },
        upsert: async row => {
          if (missingTable) return { error: missing };
          if (!state.completions.some(item => item.enrollment_id === row.enrollment_id && item.block_id === row.block_id)) state.completions.push(row);
          return { error: null };
        },
        insert: async row => { state.directInserts += 1; state.attempts.push({ ...row, created_at: new Date(state.now()).toISOString() }); return { error: null }; },
        then: resolve => {
          if (missingTable) return resolve({ data: null, error: missing });
          const rows = rowsOf().filter(matchRow);
          resolve(head ? { count: rows.length, data: null, error: null } : { data: rows.slice(0, max), error: null });
        },
      };
      return query;
    },
  };
}

export const build = (options, clock = { time: T0 }) => {
  const db = fakeDb(options);
  db.state.now = () => clock.time;
  return { db, clock, service: createLearningProgressService(db, { now: () => clock.time }) };
};
