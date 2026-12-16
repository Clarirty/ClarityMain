import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Reglas de orden del backend: routes → services → datos. Las rutas no consultan la base ni importan su cliente,
// y los servicios no dependen de las rutas. Si una ruta necesita datos, los pide a un servicio.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const jsFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : jsFiles(path);
    return entry.name.endsWith('.js') ? [path] : [];
  });

const importsOf = (file) => [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((match) => match[1]);
const offenders = (folder, forbidden) =>
  jsFiles(join(ROOT, folder)).flatMap((file) => importsOf(file).filter((target) => forbidden.test(target)).map((target) => `${relative(ROOT, file)} -> ${target}`));

describe('orden del backend', () => {
  it('las rutas no importan el cliente de la base de datos: los datos los pide cada servicio', () => {
    expect(offenders('routes', /config\/supabase/)).toEqual([]);
  });

  it('las rutas no consultan la base ni escriben en ella directamente', () => {
    const direct = jsFiles(join(ROOT, 'routes')).filter((file) => /\bsupabase\b\s*\.\s*(from|rpc)\(|clarityAuthSupabase\s*\./.test(readFileSync(file, 'utf8')));
    expect(direct.map((file) => relative(ROOT, file))).toEqual([]);
  });

  it('los servicios no dependen de las rutas', () => {
    expect(offenders('services', /(^|\/)routes\//)).toEqual([]);
  });

  it('las utilidades no dependen de las rutas ni de los servicios de negocio, salvo las de configuración', () => {
    expect(offenders('utils', /(^|\/)routes\//)).toEqual([]);
  });

  it('el esquema de uuid y el error de negocio común viven en validations/ y utils/, no en un módulo de cursos', () => {
    const modulesOfCourses = /services\/coursePolicy\.js$/;
    const leaks = ['routes', 'services'].flatMap((folder) =>
      jsFiles(join(ROOT, folder)).flatMap((file) => {
        const source = readFileSync(file, 'utf8');
        const importsFromPolicy = [...source.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]([^'"]*coursePolicy\.js)['"]/g)].filter((match) => modulesOfCourses.test(match[2]) || match[2].endsWith('coursePolicy.js'));
        return importsFromPolicy.filter((match) => /\b(uuidSchema|courseError)\b/.test(match[1])).map(() => relative(ROOT, file));
      })
    );
    expect(leaks).toEqual([]);
  });
});
