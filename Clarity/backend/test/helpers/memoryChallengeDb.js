/**
 * Base en memoria para las pruebas de desafíos: lo justo de supabase-js (select con eq/in/not y conteos head)
 * y las dos funciones del script 0035, con la misma regla de revisión que la base real.
 */
export function memoryChallengeDb({ now = () => Date.now() } = {}) {
  const state = { publications: [], publicationLog: [], progress: [], events: [], assignments: [], rpc: [] };
  const tables = { challenge_publications: () => state.publications, challenge_progress: () => state.progress, challenge_assignments: () => state.assignments };

  const query = (rows, { head = false } = {}) => {
    let filtered = [...rows];
    const builder = {
      eq: (column, value) => { filtered = filtered.filter(row => row[column] === value); return builder; },
      in: (column, values) => { filtered = filtered.filter(row => values.includes(row[column])); return builder; },
      not: (column, operator, value) => {
        if (operator !== 'is' || value !== null) throw new Error('not() solo admite "is null" en esta base de prueba');
        filtered = filtered.filter(row => row[column] !== null && row[column] !== undefined);
        return builder;
      },
      order: () => builder,
      range: (from, to) => { filtered = filtered.slice(from, to + 1); return builder; },
      then: (resolve, reject) => Promise.resolve(head ? { data: null, count: filtered.length, error: null } : { data: filtered.map(row => ({ ...row })), error: null }).then(resolve, reject),
    };
    return builder;
  };

  const db = {
    state,
    from(table) {
      if (!tables[table]) throw new Error(`Tabla inesperada: ${table}`);
      return {
        select: (_columns, options = {}) => query(tables[table](), options),
        // upsert con ignoreDuplicates sobre la llave (user_id, company_id, day, slot), como el script 0036.
        upsert: async (rows) => {
          if (table !== 'challenge_assignments') throw new Error(`upsert inesperado en ${table}`);
          for (const row of rows) {
            const taken = state.assignments.some(item => item.user_id === row.user_id && item.company_id === row.company_id && item.day === row.day && item.slot === row.slot);
            if (!taken) state.assignments.push({ ...row, created_at: new Date(now()).toISOString() });
          }
          return { data: null, error: null };
        },
      };
    },
    async rpc(name, args) {
      state.rpc.push({ name, args });
      if (name === 'set_challenge_publication') {
        const row = { challenge_id: args.p_challenge_id, status: args.p_status, version: args.p_version, changed_by: args.p_changed_by, changed_at: new Date().toISOString() };
        state.publications = state.publications.filter(item => item.challenge_id !== row.challenge_id).concat(row);
        state.publicationLog.push(row);
        return { data: row, error: null };
      }
      if (name === 'save_challenge_progress') {
        const key = row => row.user_id === args.p_user_id && row.company_id === args.p_company_id && row.challenge_id === args.p_challenge_id;
        const existing = state.progress.find(key);
        const fields = {
          version: args.p_progress.version, state: args.p_progress.state, runs: args.p_progress.runs,
          first_score: args.p_progress.first_score, best_score: args.p_progress.best_score, completed_at: args.p_progress.completed_at,
          updated_at: new Date(now()).toISOString(),
        };
        let saved;
        if (args.p_expected_revision === 0) {
          if (existing) return { data: null, error: { message: 'CHALLENGE_CONFLICT' } };
          saved = { user_id: args.p_user_id, company_id: args.p_company_id, challenge_id: args.p_challenge_id, ...fields, revision: 1 };
          state.progress.push(saved);
        } else {
          if (!existing || existing.revision !== args.p_expected_revision) return { data: null, error: { message: 'CHALLENGE_CONFLICT' } };
          Object.assign(existing, fields, { revision: existing.revision + 1 });
          saved = existing;
        }
        for (const event of args.p_events) state.events.push({ user_id: args.p_user_id, challenge_id: args.p_challenge_id, version: saved.version, kind: event.kind, payload: event.payload });
        return { data: { ...saved }, error: null };
      }
      throw new Error(`Función inesperada: ${name}`);
    },
  };
  return db;
}
