import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCourseMarkdown } from '../services/courses/markdownCourseImport.js';

const VALID = `<!-- Instrucciones de la plantilla: se ignoran. -->
# Excel básico para bodega
descripción: Registro de inventario sin errores.
competencias: Excel Básico, Jira
horas: 2,5

## Qué es una hoja de cálculo
Texto con **negrita** y una lista:

- uno
- dos

### Subtítulo dentro del módulo

\`\`\`
# esto es código, no un curso nuevo
\`\`\`

## Video: Primeros pasos
https://www.youtube.com/watch?v=abc

## Quiz: Repaso
1. ¿Qué celda suma un rango?
   - [ ] =PROMEDIO(A1:A5)
   - [x] =SUMA(A1:A5)
2. ¿Excel guarda fórmulas?
   - [X] Sí
   - [ ] No

`;

test('un archivo es un curso con lectura, video y quiz', () => {
  const excel = parseCourseMarkdown(VALID);
  assert.deepEqual(excel.errors, []);
  assert.equal(excel.title, 'Excel básico para bodega');
  assert.equal(excel.description, 'Registro de inventario sin errores.');
  assert.deepEqual(excel.competencies, ['Excel Básico', 'Jira']);
  assert.equal(excel.duration_hours, 2.5);
  assert.deepEqual(excel.content_blocks.map(block => [block.type, block.title, block.order]), [
    ['rich_text', 'Qué es una hoja de cálculo', 1],
    ['video', 'Primeros pasos', 2],
    ['quiz', 'Repaso', 3],
  ]);
  const reading = excel.content_blocks[0].data.text;
  assert.match(reading, /<strong>negrita<\/strong>/);
  assert.match(reading, /<li>uno<\/li>/);
  assert.match(reading, /<h3>Subtítulo dentro del módulo<\/h3>/);
  assert.match(reading, /# esto es código, no un curso nuevo/);
  assert.equal(excel.content_blocks[1].data.url, 'https://www.youtube.com/watch?v=abc');
  assert.deepEqual(excel.content_blocks[2].data.questions, [
    { question: '¿Qué celda suma un rango?', options: ['=PROMEDIO(A1:A5)', '=SUMA(A1:A5)'], correctIndex: 1 },
    { question: '¿Excel guarda fórmulas?', options: ['Sí', 'No'], correctIndex: 0 },
  ]);
});

test('un segundo "#" en el mismo archivo es un error: cada archivo es un solo curso', () => {
  const course = parseCourseMarkdown(`${VALID}\n# Otro curso\ndescripción: d\ncompetencias: Jira\n## Módulo\ntexto\n`);
  assert.equal(course.title, 'Excel básico para bodega');
  assert.equal(course.content_blocks.length, 3);
  assert.equal(course.errors.length, 1);
  assert.match(course.errors[0].message, /^Cada archivo es un solo curso y este ya empezó en la línea 2\. Pon "Otro curso" en otro archivo/);
});

test('cada error dice la línea y qué corregir', () => {
  const course = parseCourseMarkdown(`# Curso con errores
competencias: Excel Básico, Jira, Trello, KPIs
algo suelto

## Quiz: Repaso
1. ¿Sin correcta?
   - [ ] a
   - [ ] b
2. ¿Dos correctas?
   - [x] a
   - [x] b
3. ¿Una sola opción?
   - [x] a
texto que no es pregunta ni opción

## Video: Sin URL
esto no es una url

## Vacío
`);
  const messages = course.errors.map(error => `${error.line}: ${error.message}`);
  assert.ok(messages.some(message => message.startsWith('1: Falta la línea "descripción')));
  assert.ok(messages.some(message => message.startsWith('1: Un curso admite hasta 3 competencias')));
  assert.ok(messages.some(message => message.startsWith('3: Antes del primer módulo solo van')));
  assert.ok(messages.some(message => message.startsWith('6: La pregunta 1') && message.includes('(tiene 0)')));
  assert.ok(messages.some(message => message.startsWith('9: La pregunta 2') && message.includes('(tiene 2)')));
  assert.ok(messages.some(message => message.startsWith('12: La pregunta 3') && message.includes('al menos 2 opciones')));
  assert.ok(messages.some(message => message.startsWith('14: En un quiz solo van preguntas')));
  assert.ok(messages.some(message => message.startsWith('17: El video "Sin URL" necesita una URL')));
  assert.ok(messages.some(message => message.startsWith('19: El módulo "Vacío" está vacío')));
});

test('el HTML de las lecturas sale saneado', () => {
  const course = parseCourseMarkdown(`# Curso
descripción: d
competencias: Jira

## Lectura
<script>alert(1)</script>
[enlace](javascript:alert(1)) y <img src="x" onerror="alert(1)">
`);
  const html = course.content_blocks[0].data.text;
  assert.doesNotMatch(html, /<script|onerror|javascript:/i);
});

test('sin título, o con texto antes del título, lo explica', () => {
  assert.equal(parseCourseMarkdown('').errors[0].message, 'El archivo no tiene curso: la primera línea debe ser "# Título del curso".');
  const course = parseCourseMarkdown('hola\n## Módulo suelto\n# Curso\ndescripción: d\ncompetencias: Jira\n## M\ntexto');
  assert.deepEqual(course.errors.map(error => error.line), [1, 2]);
  assert.equal(course.title, 'Curso');
});

test('respeta los límites del editor de cursos', () => {
  const longTitle = 'T'.repeat(101);
  const course = parseCourseMarkdown(`# ${longTitle}\ndescripción: ${'d'.repeat(301)}\ncompetencias: Jira\nhoras: -1\n## M\ntexto`);
  const messages = course.errors.map(error => error.message);
  assert.ok(messages.some(message => message.includes('el máximo es 100')));
  assert.ok(messages.some(message => message.includes('el máximo es 300')));
  assert.ok(messages.some(message => message.startsWith('Las horas deben ser un número')));
});
