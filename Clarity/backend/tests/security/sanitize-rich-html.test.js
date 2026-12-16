import { beforeEach, describe, expect, it } from 'vitest';
import { sanitizeContentBlocks, sanitizeRichHtml } from '../../utils/sanitizeRichHtml.js';
import { createCourse, updateCourse, updateCourseContent } from '../../services/courseService.js';
import { queriesOn, state } from '../helpers/fakes.js';

describe('sanitizeRichHtml', () => {
  it('conserva lo que genera el editor', () => {
    const html =
      '<h2>Título</h2><p style="text-align: center;">Hola <strong>mundo</strong> <a href="https://clarity.test" target="_blank">enlace</a></p>' +
      '<div class="callout-idea-clave" contenteditable="true"><p class="callout-idea-clave__text" data-placeholder="x">Idea</p></div>' +
      '<figure class="editor-image-figure align-center"><img src="data:image/png;base64,AAAA" alt="a" class="editor-img-item" style="width: 200px;"><figcaption>pie</figcaption></figure>';
    const out = sanitizeRichHtml(html);
    expect(out).toContain('<h2>Título</h2>');
    expect(out).toContain('<strong>mundo</strong>');
    expect(out).toContain('style="text-align:center"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('class="callout-idea-clave"');
    expect(out).toContain('data:image/png;base64,AAAA');
    expect(out).toContain('width:200px');
  });

  it.each([
    ['script', '<p>a</p><script>alert(1)</script>', /script|alert/],
    ['evento en imagen', '<img src="https://x.test/a.png" onerror="alert(1)">', /onerror|alert/],
    ['javascript: en enlace', '<a href="javascript:alert(1)">x</a>', /javascript/],
    ['iframe', '<iframe src="https://evil.test"></iframe>', /iframe/],
    ['svg con script', '<svg onload="alert(1)"><script>1</script></svg>', /svg|onload|alert/],
    ['imagen data: que no es de mapa de bits', '<img src="data:text/html;base64,PHNjcmlwdD4=">', /data:text/],
    ['imagen data:image/svg+xml', '<img src="data:image/svg+xml;base64,PHN2Zz4=">', /svg/],
    ['estilo con url()', '<p style="background: url(https://evil.test/x)">x</p>', /url\(|background/],
    ['estilo con position', '<p style="position: fixed; top: 0">x</p>', /position/],
    ['estilo con escape CSS', String.raw`<p style="color: u\72l(x)">x</p>`, /color/],
    ['enlace con // relativo al protocolo', '<a href="//evil.test">x</a>', /evil/],
    ['formulario', '<form action="https://evil.test"><input></form>', /form|input/],
  ])('elimina %s', (_name, input, forbidden) => {
    expect(sanitizeRichHtml(input)).not.toMatch(forbidden);
  });

  it('devuelve texto vacío si no recibe texto', () => {
    expect(sanitizeRichHtml(undefined)).toBe('');
    expect(sanitizeRichHtml(null)).toBe('');
    expect(sanitizeRichHtml('')).toBe('');
  });
});

describe('sanitizeContentBlocks', () => {
  it('sanea solo el texto de los bloques rich_text y deja el resto igual', () => {
    const quiz = { id: 'q', type: 'quiz', data: { questions: [{ question: '<b>?</b>' }] } };
    const blocks = [{ id: 'a', type: 'rich_text', title: 'T', data: { text: '<p>ok</p><script>x</script>' } }, quiz];
    const out = sanitizeContentBlocks(blocks);
    expect(out[0]).toEqual({ id: 'a', type: 'rich_text', title: 'T', data: { text: '<p>ok</p>' } });
    expect(out[1]).toBe(quiz);
  });

  it('no toca lo que no es una lista', () => {
    expect(sanitizeContentBlocks(undefined)).toBeUndefined();
  });
});

describe('el curso se guarda ya saneado', () => {
  const dirty = [{ id: 'a', type: 'rich_text', data: { text: '<p>ok</p><img src=x onerror="alert(1)">' } }];
  const savedBlocks = (operation) =>
    queriesOn('courses', operation).at(-1).ops.find(([op]) => op === operation)[1][0];

  beforeEach(() => {
    state.tables.courses = { data: { id: 'c1' }, error: null };
  });

  it('al crear', async () => {
    await createCourse({ title: 'T', description: 'D', content_blocks: dirty });
    expect(savedBlocks('insert')[0].content_blocks[0].data.text).not.toMatch(/onerror/);
  });

  it('al actualizar el curso', async () => {
    await updateCourse('c1', { title: 'T', description: 'D', content_blocks: dirty }, undefined);
    expect(savedBlocks('update').content_blocks[0].data.text).not.toMatch(/onerror/);
  });

  it('al actualizar solo el contenido', async () => {
    await updateCourseContent('c1', dirty, undefined);
    expect(savedBlocks('update').content_blocks[0].data.text).not.toMatch(/onerror/);
  });
});
