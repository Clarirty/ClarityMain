import { describe, expect, it } from 'vitest';
import { buildCsp, cspPlugin } from './csp.js';

const directive = (csp, name) => csp.split('; ').find((part) => part.startsWith(`${name} `)) ?? '';

describe('buildCsp', () => {
  it('por defecto solo permite lo propio y prohíbe objetos y base ajena', () => {
    const csp = buildCsp();
    expect(directive(csp, 'default-src')).toBe("default-src 'self'");
    expect(directive(csp, 'object-src')).toBe("object-src 'none'");
    expect(directive(csp, 'base-uri')).toBe("base-uri 'self'");
    expect(directive(csp, 'form-action')).toBe("form-action 'self'");
  });

  it('no permite scripts en línea ni eval', () => {
    const scripts = directive(buildCsp(), 'script-src');
    expect(scripts).not.toMatch(/unsafe-inline|unsafe-eval/);
  });

  it('permite conectar solo a la API configurada', () => {
    expect(directive(buildCsp({ apiUrl: 'https://api.clarity.test/api' }), 'connect-src')).toBe("connect-src 'self' https://api.clarity.test");
    expect(directive(buildCsp({ apiUrl: 'no es una url' }), 'connect-src')).toBe("connect-src 'self'");
  });

  it('permite los videos que usa el visor y nada más en frames', () => {
    const frames = directive(buildCsp(), 'frame-src');
    expect(frames).toContain('https://www.youtube.com');
    expect(frames).toContain('https://player.vimeo.com');
    expect(frames).not.toContain("'self'");
  });
});

describe('cspPlugin', () => {
  it('solo actúa al construir y añade la etiqueta meta', () => {
    const plugin = cspPlugin({ apiUrl: 'https://api.clarity.test/api' });
    expect(plugin.apply).toBe('build');
    const [tag] = plugin.transformIndexHtml();
    expect(tag).toMatchObject({ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy' } });
    expect(tag.attrs.content).toContain('https://api.clarity.test');
  });
});
