import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Reglas de orden del frontend. Lo que comparten varios paneles vive en `src/features` o `src/components`;
// ningún panel (Admin, Empleado, Proveedor) ni componente común importa del panel Developer.
const SRC = dirname(fileURLToPath(import.meta.url));

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.(jsx?|css)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [path] : [];
  });

const importsOf = (file) => [...readFileSync(file, "utf8").matchAll(/(?:from|import|@import)\s+["']([^"']+)["']/g)].map((match) => match[1]);

describe("orden del frontend", () => {
  it("fuera del panel Developer nadie importa de él (solo App.jsx lo monta como ruta)", () => {
    const offenders = files(SRC)
      .filter((file) => !relative(SRC, file).startsWith(`pages${sep}DashboardDeveloper${sep}`) && relative(SRC, file) !== "App.jsx")
      .flatMap((file) => importsOf(file).filter((target) => target.includes("DashboardDeveloper")).map((target) => `${relative(SRC, file)} -> ${target}`));
    expect(offenders).toEqual([]);
  });

  it("los componentes comunes, las funcionalidades compartidas y las utilidades no importan de las páginas", () => {
    const shared = ["components", "features", "lib", "hooks", "auth"];
    const offenders = files(SRC)
      .filter((file) => shared.some((folder) => relative(SRC, file).startsWith(`${folder}${sep}`)))
      .flatMap((file) => importsOf(file).filter((target) => /(^|\/)pages\//.test(target)).map((target) => `${relative(SRC, file)} -> ${target}`));
    expect(offenders).toEqual([]);
  });

  it("lo compartido existe donde debe: cursos, tickets y personas en features", () => {
    for (const folder of ["courses", "tickets", "people"]) expect(readdirSync(join(SRC, "features")).includes(folder)).toBe(true);
  });
});
