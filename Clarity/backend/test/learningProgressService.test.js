import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyedBlocks, minimumSecondsFor, MAX_QUIZ_ATTEMPTS_PER_DAY, MAX_QUIZ_ATTEMPTS_PER_HOUR } from '../services/learningProgressService.js';
import { courseContentChanged } from '../services/courses/courseContentVersion.js';
import { actor, build, course, T0, words } from './helpers/learningProgressFakes.js';

const unlockQuiz = db => {
  db.state.completions = ['b1', 'b2'].map(block_id => ({ enrollment_id: 'e1', block_id, completed_at: new Date(T0).toISOString() }));
  db.state.enrollment.progress = { completed_block_ids: ['b1', 'b2'], last_block_id: 'q1' };
};

test('un bloque se completa cuando pasó el tiempo mínimo, y queda registrado por el servidor', async () => {
  const { db, clock, service } = build();
  clock.time = T0 + 16_000;
  const saved = await service.completeBlock(actor, 'e1', 'b1');
  assert.deepEqual(saved.progress.completed_block_ids, ['b1']);
  assert.equal(saved.status, 'in_progress');
  assert.deepEqual(db.state.completions.map(item => item.block_id), ['b1']);
});

test('completar demasiado rápido se rechaza y no registra nada', async () => {
  const { db, clock, service } = build();
  clock.time = T0 + 3_000;
  await assert.rejects(service.completeBlock(actor, 'e1', 'b1'), { status: 429, code: 'BLOCK_TOO_FAST' });
  assert.equal(db.state.completions.length, 0);
  assert.equal(db.state.rpc.length, 0);
});

test('el tiempo se cuenta desde el bloque anterior, no desde la inscripción', async () => {
  const { clock, service } = build();
  clock.time = T0 + 600_000;
  await service.completeBlock(actor, 'e1', 'b1');
  clock.time += 5_000; // el video exige 20 s desde el bloque anterior
  await assert.rejects(service.completeBlock(actor, 'e1', 'b2'), { code: 'BLOCK_TOO_FAST' });
  clock.time += 16_000;
  assert.deepEqual((await service.completeBlock(actor, 'e1', 'b2')).progress.completed_block_ids, ['b1', 'b2']);
});

test('repetir un bloque ya completado no cambia nada', async () => {
  const { db, clock, service } = build();
  clock.time = T0 + 600_000;
  await service.completeBlock(actor, 'e1', 'b1');
  const writes = db.state.rpc.length;
  const again = await service.completeBlock(actor, 'e1', 'b1');
  assert.deepEqual(again.progress.completed_block_ids, ['b1']);
  assert.equal(db.state.rpc.length, writes);
  assert.equal(db.state.completions.length, 1);
});

test('el curso queda completado solo cuando todos los bloques están registrados, el quiz con intento aprobado', async () => {
  const { db, clock, service } = build();
  clock.time = T0 + 600_000;
  await service.completeBlock(actor, 'e1', 'b1');
  clock.time += 30_000;
  await service.completeBlock(actor, 'e1', 'b2');
  assert.equal(db.state.enrollment.status, 'in_progress');
  await assert.rejects(service.completeBlock(actor, 'e1', 'q1'), { status: 409, code: 'QUIZ_NOT_PASSED' });
  const failed = await service.submitQuiz(actor, 'e1', 'q1', [0, 1]);
  assert.deepEqual(failed, { total: 2, passed: false, results: null });
  await assert.rejects(service.completeBlock(actor, 'e1', 'q1'), { code: 'QUIZ_NOT_PASSED' });
  const passed = await service.submitQuiz(actor, 'e1', 'q1', [1, 0]);
  assert.deepEqual([passed.percentage, passed.passed, passed.results], [100, true, [true, true]]);
  const last = await service.completeBlock(actor, 'e1', 'q1');
  assert.equal(last.status, 'completed');
  assert.deepEqual(db.state.rpc.at(-1).p_progress.completed_block_ids, ['b1', 'b2', 'q1']);
  assert.equal(db.state.rpc.at(-1).p_complete, true);
});

test('el resultado del quiz no revela cuál era la respuesta correcta, y cada intento queda guardado', async () => {
  const { db, service } = build();
  unlockQuiz(db);
  const result = await service.submitQuiz(actor, 'e1', 'q1', [2, 0]);
  assert.deepEqual(result, { total: 2, passed: false, results: null });
  assert.equal(db.state.attempts.length, 1);
  assert.deepEqual(db.state.attempts[0].answers, [2, 0]);
  assert.equal(db.state.attempts[0].passed, false);
});

test('qué preguntas acertó solo se revela al aprobar: con intentos repetidos permitiría deducir la clave', async () => {
  const { db, service } = build();
  unlockQuiz(db);
  assert.equal((await service.submitQuiz(actor, 'e1', 'q1', [0, 1])).results, null);
  assert.equal((await service.submitQuiz(actor, 'e1', 'q1', [1, 1])).results, null); // acierta una: 50 %, no aprueba
  assert.deepEqual((await service.submitQuiz(actor, 'e1', 'q1', [1, 0])).results, [true, true]);
});

test('los intentos de un quiz tienen tope por día además del tope por hora', async () => {
  const { db, clock, service } = build();
  unlockQuiz(db);
  for (let hour = 0; hour < MAX_QUIZ_ATTEMPTS_PER_DAY / MAX_QUIZ_ATTEMPTS_PER_HOUR; hour += 1) {
    for (let attempt = 0; attempt < MAX_QUIZ_ATTEMPTS_PER_HOUR; attempt += 1) await service.submitQuiz(actor, 'e1', 'q1', [0, 1]);
    clock.time += 61 * 60_000;
  }
  await assert.rejects(service.submitQuiz(actor, 'e1', 'q1', [1, 0]), { status: 429, code: 'QUIZ_ATTEMPTS_EXCEEDED', message: /por hoy/ });
  clock.time += 22 * 60 * 60_000; // pasan las 24 h del primer intento
  assert.equal((await service.submitQuiz(actor, 'e1', 'q1', [1, 0])).passed, true);
});

test('los intentos de un quiz tienen tope por hora', async () => {
  const { db, clock, service } = build();
  unlockQuiz(db);
  for (let attempt = 0; attempt < MAX_QUIZ_ATTEMPTS_PER_HOUR; attempt += 1) await service.submitQuiz(actor, 'e1', 'q1', [0, 1]);
  await assert.rejects(service.submitQuiz(actor, 'e1', 'q1', [0, 1]), { status: 429, code: 'QUIZ_ATTEMPTS_EXCEEDED' });
  clock.time += 61 * 60_000;
  assert.equal((await service.submitQuiz(actor, 'e1', 'q1', [1, 0])).passed, true);
});

test('las respuestas del quiz se validan: cantidad, enteros y dentro de las opciones; y solo un quiz se califica', async () => {
  const { db, service } = build();
  unlockQuiz(db);
  for (const answers of [[1], [1, 0, 0], [1, 5], [1.5, 0], ['1', 0], [-1, 0], null, undefined]) {
    await assert.rejects(service.submitQuiz(actor, 'e1', 'q1', answers), { status: 400, code: 'INVALID_QUIZ_ANSWERS' });
  }
  await assert.rejects(service.submitQuiz(actor, 'e1', 'b1', [0]), { status: 400, code: 'NOT_A_QUIZ' });
  assert.equal(db.state.attempts.length, 0);
});

test('solo se puede avanzar en la propia inscripción y en módulos que existen', async () => {
  const { service } = build();
  await assert.rejects(service.completeBlock({ id: 'otra', company_id: 'acme' }, 'e1', 'b1'), { status: 404, code: 'ENROLLMENT_NOT_FOUND' });
  await assert.rejects(service.completeBlock({ id: 'u1', company_id: 'otra' }, 'e1', 'b1'), { code: 'ENROLLMENT_NOT_FOUND' });
  await assert.rejects(service.completeBlock(actor, 'e1', 'no-existe'), { status: 404, code: 'BLOCK_NOT_FOUND' });
  await assert.rejects(service.submitQuiz(actor, 'e1', 'no-existe', [0]), { code: 'BLOCK_NOT_FOUND' });
});

test('los módulos futuros no se pueden completar, abrir ni evaluar antes de desbloquearlos', async () => {
  const { db, clock, service } = build();
  clock.time = T0 + 600_000;
  await assert.rejects(service.completeBlock(actor, 'e1', 'b2'), { status: 409, code: 'BLOCK_LOCKED' });
  await assert.rejects(service.savePosition(actor, 'e1', 'q1'), { status: 409, code: 'BLOCK_LOCKED' });
  await assert.rejects(service.submitQuiz(actor, 'e1', 'q1', [1, 0]), { status: 409, code: 'BLOCK_LOCKED' });
  assert.equal(db.state.completions.length, 0);
  assert.equal(db.state.attempts.length, 0);
  const first = await service.completeBlock(actor, 'e1', 'b1', 'q1');
  assert.equal(first.progress.last_block_id, 'b1');
  assert.equal((await service.savePosition(actor, 'e1', 'b2')).progress.last_block_id, 'b2');
});

test('guardar la posición recuerda el módulo pero no cuenta como avance', async () => {
  const { db, service } = build();
  const saved = await service.savePosition(actor, 'e1', 'b1');
  assert.deepEqual(saved.progress, { completed_block_ids: [], last_block_id: 'b1' });
  assert.equal(db.state.rpc.at(-1).p_complete, false);
  assert.equal(db.state.completions.length, 0);
  assert.equal((await service.savePosition(actor, 'e1', null)).progress.last_block_id, null);
});

test('recordar la posición usa los bloques en memoria y conserva lo ya completado', async () => {
  const { db, clock, service } = build();
  clock.time = T0 + 600_000;
  await service.completeBlock(actor, 'e1', 'b1');
  db.state.enrollmentSelects.length = 0;
  const saved = await service.savePosition(actor, 'e1', 'b2');
  assert.deepEqual(saved.progress, { completed_block_ids: ['b1'], last_block_id: 'b2' });
  assert.equal(db.state.enrollmentSelects.length, 1);
  assert.ok(!db.state.enrollmentSelects[0].includes('content_blocks'));
  assert.equal(db.state.courseReads, 1);
});

test('al completar un bloque se puede recordar el módulo siguiente en la misma escritura', async () => {
  const { db, clock, service } = build();
  clock.time = T0 + 600_000;
  const saved = await service.completeBlock(actor, 'e1', 'b1', 'b2');
  assert.equal(saved.progress.last_block_id, 'b2');
  assert.equal(db.state.rpc.length, 1);
  // Un módulo siguiente que no existe se ignora: queda el último guardado.
  clock.time += 30_000;
  const second = await service.completeBlock(actor, 'e1', 'b2', 'no-existe');
  assert.equal(second.progress.last_block_id, 'b2');
});

test('completar un bloque hace una sola lectura de la inscripción (con sus bloques completados dentro)', async () => {
  const { db, clock, service } = build();
  clock.time = T0 + 600_000;
  await service.completeBlock(actor, 'e1', 'b1');
  assert.equal(db.state.enrollmentSelects.length, 1);
  assert.ok(db.state.enrollmentSelects[0].includes('learning_block_completions'));
});

test('un curso ya completado no se reabre por completar bloques otra vez', async () => {
  const { db, service } = build({ enrollment: { status: 'completed' } });
  const result = await service.completeBlock(actor, 'e1', 'b1');
  assert.equal(result.status, 'completed');
  assert.equal(db.state.rpc.length, 0);
});

test('minimumSecondsFor: lectura proporcional con tope, video fijo y mínimo para lo demás', () => {
  assert.equal(minimumSecondsFor({ type: 'rich_text', data: { text: words(200) } }), 15);
  assert.equal(minimumSecondsFor({ type: 'rich_text', data: { text: words(5) } }), 2);
  assert.equal(minimumSecondsFor({ type: 'rich_text', data: { text: words(5000) } }), 120);
  assert.equal(minimumSecondsFor({ type: 'rich_text', data: { text: '<p>texto con &nbsp; <b>etiquetas</b></p>' } }), 2);
  assert.equal(minimumSecondsFor({ type: 'video', data: {} }), 20);
  assert.equal(minimumSecondsFor({ type: 'otro' }), 2);
});

test('keyedBlocks ordena como el visor y usa la posición si el bloque no tiene id', () => {
  const keyed = keyedBlocks({ content_blocks: [{ id: 'b', order: 2 }, { order: 1 }, { id: 'c', order: 3 }] });
  assert.deepEqual(keyed.map(item => item.key), ['0', 'b', 'c']);
  assert.deepEqual(keyedBlocks(null), []);
});

test('los bloques del curso se leen una vez y no en cada clic', async () => {
  const { db, clock, service } = build();
  clock.time = T0 + 600_000;
  await service.completeBlock(actor, 'e1', 'b1');
  clock.time += 30_000;
  await service.completeBlock(actor, 'e1', 'b2');
  await service.submitQuiz(actor, 'e1', 'q1', [0, 1]);
  assert.equal(db.state.courseReads, 1);
});

test('recordar la posición valida los módulos y reutiliza el contenido del curso en memoria', async () => {
  const { db, service } = build();
  await service.savePosition(actor, 'e1', 'b1');
  await service.savePosition(actor, 'e1', 'b1');
  assert.equal(db.state.courseReads, 1);
});

test('cada servicio tiene su propia memoria: un curso editado se vuelve a leer en otro servicio', async () => {
  const first = build();
  const second = build();
  unlockQuiz(first.db);
  unlockQuiz(second.db);
  await first.service.submitQuiz(actor, 'e1', 'q1', [0, 1]);
  await second.service.submitQuiz(actor, 'e1', 'q1', [0, 1]);
  assert.equal(first.db.state.courseReads + second.db.state.courseReads, 2);
});

test('slimBlocks conserva lo necesario para validar y no arrastra los textos ni los videos', async () => {
  const { slimBlocks } = await import('../services/learningProgressService.js');
  const slim = slimBlocks(course);
  assert.deepEqual(slim.map(item => item.key), ['b1', 'b2', 'q1']);
  assert.deepEqual(slim[0].block, { type: 'rich_text', minSeconds: 15 });
  assert.deepEqual(slim[1].block, { type: 'video', minSeconds: 20 });
  assert.deepEqual(slim[2].block, { type: 'quiz', questions: [{ optionCount: 3, correctIndex: 1 }, { optionCount: 2, correctIndex: 0 }] });
  assert.ok(!JSON.stringify(slim).includes('palabra') && !JSON.stringify(slim).includes('cdn.test'));
});

test('al guardar o borrar un curso, el siguiente clic lee el contenido nuevo y no el de la memoria corta', async () => {
  const { db, clock, service } = build();
  clock.time = T0 + 600_000;
  await service.completeBlock(actor, 'e1', 'b1');
  clock.time += 30_000;
  await service.completeBlock(actor, 'e1', 'b2');
  assert.equal(db.state.courseReads, 1); // la segunda vez salió de la memoria
  courseContentChanged('c1');
  await service.completeBlock(actor, 'e1', 'b2');
  assert.equal(db.state.courseReads, 2); // el curso cambió: se lee de nuevo
  courseContentChanged('otro-curso');
  await service.completeBlock(actor, 'e1', 'b2');
  assert.equal(db.state.courseReads, 2); // otro curso no afecta a este
});

test('el intento se cuenta y se registra en una sola llamada atómica a la base, no leyendo y luego insertando', async () => {
  const { db, service } = build();
  unlockQuiz(db);
  await service.submitQuiz(actor, 'e1', 'q1', [1, 0]);
  assert.equal(db.state.attemptRpcs.length, 1);
  assert.deepEqual(db.state.attemptRpcs[0], {
    p_enrollment_id: 'e1', p_block_id: 'q1', p_answers: [1, 0], p_correct: 2, p_total: 2, p_passed: true,
    p_max_per_hour: MAX_QUIZ_ATTEMPTS_PER_HOUR, p_max_per_day: MAX_QUIZ_ATTEMPTS_PER_DAY,
  });
  assert.equal(db.state.directInserts, 0);
});

