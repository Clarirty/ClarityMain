import test from 'node:test';
import assert from 'node:assert/strict';
import { createCourseImportService, importCreationKey, IMPORT_MAX_FILES } from '../services/courses/courseImportService.js';
import { uuidSchema } from '../validations/ids.js';

/** Base en memoria con lo que usa la carga: leer la taxonomía por páginas y buscar cursos por clave. */
function fakeDb({ skills = [], courses = [] } = {}) {
  return {
    from(table) {
      const rows = table === 'skills' ? skills : courses;
      const state = { in: null, range: null };
      const query = {
        select: () => query,
        order: () => query,
        in: (column, values) => { state.in = row => values.includes(row[column]); return query; },
        range: (from, to) => { state.range = [from, to]; return query; },
        then: (resolve, reject) => {
          let data = rows.filter(row => !state.in || state.in(row));
          if (state.range) data = data.slice(state.range[0], state.range[1] + 1);
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

const developer = { id: 'dev-1', role: 'Developer' };
const skills = [{ id: 's1', skill: 'Excel Básico' }, { id: 's2', skill: 'Comunicación asertiva' }];
const course = (title, competencies = 'excel basico') => `# ${title}\ndescripción: Curso de prueba.\ncompetencias: ${competencies}\n\n## Módulo\nTexto.\n`;

test('la clave de creación es un uuid válido y estable por persona y título', () => {
  const key = importCreationKey('dev-1', 'Excel  Básico');
  assert.equal(uuidSchema.safeParse(key).success, true);
  assert.equal(key, importCreationKey('dev-1', 'excel básico'));
  assert.notEqual(key, importCreationKey('dev-2', 'Excel Básico'));
});

test('la vista previa trata cada archivo como un curso, reconoce competencias sin importar tildes y marca lo ya cargado', async () => {
  const existingKey = importCreationKey('dev-1', 'Ya cargado');
  const service = createCourseImportService(fakeDb({ skills, courses: [{ id: 'c-old', creation_key: existingKey }] }));
  const result = await service.preview(developer, [
    { name: 'nuevo.md', content: course('Nuevo') },
    { name: 'ya.md', content: course('Ya cargado') },
    { name: 'error.md', content: course('Con error', 'Excell') },
    { name: 'repetido.md', content: course('nuevo') },
    { name: 'dos.md', content: course('Primero') + course('Segundo') },
  ]);
  assert.deepEqual(result.courses.map(item => [item.file, item.title, item.status]), [
    ['nuevo.md', 'Nuevo', 'ready'],
    ['ya.md', 'Ya cargado', 'exists'],
    ['error.md', 'Con error', 'error'],
    ['repetido.md', 'nuevo', 'error'],
    ['dos.md', 'Primero', 'error'],
  ]);
  assert.deepEqual(result.courses[0].competencies, ['Excel Básico']);
  assert.deepEqual(result.courses[0].modules, [{ type: 'rich_text', title: 'Módulo' }]);
  assert.equal(result.courses[1].existing_id, 'c-old');
  assert.match(result.courses[2].errors[0].message, /"Excell" no existe/);
  assert.match(result.courses[3].errors[0].message, /Otro archivo de esta carga tiene el mismo título \(nuevo\.md\)/);
  assert.match(result.courses[4].errors[0].message, /Cada archivo es un solo curso/);
  assert.deepEqual(result.totals, { ready: 1, exists: 1, error: 3 });
});

test('solo el equipo de Clarity puede cargar cursos de forma masiva', async () => {
  const service = createCourseImportService(fakeDb({ skills }));
  await assert.rejects(service.preview({ id: 'adm', role: 'Admin' }, [{ name: 'a.md', content: course('X') }]), { status: 403, code: 'IMPORT_REQUIRES_DEVELOPER' });
});

test(`no acepta más de ${IMPORT_MAX_FILES} archivos por carga`, async () => {
  const service = createCourseImportService(fakeDb({ skills }));
  const files = Array.from({ length: IMPORT_MAX_FILES + 1 }, (_, index) => ({ name: `${index}.md`, content: course(`Curso ${index}`) }));
  await assert.rejects(service.preview(developer, files), { status: 400, code: 'IMPORT_TOO_MANY_FILES' });
});

test('la carga crea como borradores solo los cursos listos y reporta el resto', async () => {
  const existingKey = importCreationKey('dev-1', 'Ya cargado');
  const saved = [];
  const save = async (actor, input) => {
    if (input.title === 'Falla al guardar') throw Object.assign(new Error('INVALID_COMPETENCIES'), {});
    saved.push(input);
    return { id: `id-${saved.length}` };
  };
  const service = createCourseImportService(fakeDb({ skills, courses: [{ id: 'c-old', creation_key: existingKey }] }), { save });
  const result = await service.run(developer, ['Nuevo', 'Ya cargado', 'Con error', 'Falla al guardar'].map(title => ({ name: `${title}.md`, content: course(title, title === 'Con error' ? 'Nada' : undefined) })));

  assert.equal(saved.length, 1);
  assert.equal(saved[0].status, 'draft');
  assert.equal(saved[0].creation_key, importCreationKey('dev-1', 'Nuevo'));
  assert.deepEqual(saved[0].competencies, ['Excel Básico']);
  assert.equal(saved[0].content_blocks[0].type, 'rich_text');
  assert.deepEqual(result.results.map(item => [item.title, item.status]), [
    ['Nuevo', 'created'], ['Ya cargado', 'skipped'], ['Con error', 'error'], ['Falla al guardar', 'error'],
  ]);
  assert.match(result.results[3].errors[0].message, /competencias existentes/);
  assert.deepEqual(result.totals, { created: 1, skipped: 1, error: 2 });
});
