import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { parseTaxonomyFile } from "./parseTaxonomyFile";

const toBuffer = (rows, bookType) => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "Hoja1");
  const bytes = XLSX.write(workbook, { type: "array", bookType });
  return bytes instanceof ArrayBuffer ? bytes : new Uint8Array(bytes).buffer;
};

const ROWS = [
  ["Categoría", "Subcategoría", "Habilidad", "Descripción"],
  ["Blandas", "Equipos", "Liderazgo", "Guiar equipos"],
  ["Técnicas", "Ofimática", "Excel avanzado", ""],
];

const EXPECTED = [
  { category: "Blandas", subcategory: "Equipos", skill: "Liderazgo", description: "Guiar equipos" },
  { category: "Técnicas", subcategory: "Ofimática", skill: "Excel avanzado", description: "" },
];

describe("parseTaxonomyFile: formatos que acepta Cargar / Reemplazar taxonomía", () => {
  it.each([
    ["xlsx", "xlsx"],
    ["xls (Excel antiguo)", "biff8"],
    ["csv", "csv"],
  ])("lee un archivo %s", async (_label, bookType) => {
    const { items } = await parseTaxonomyFile(toBuffer(ROWS, bookType));
    expect(items).toEqual(EXPECTED);
  });

  it("lee un archivo tsv (columnas separadas por tabulación)", async () => {
    const tsv = ROWS.map((row) => row.join("\t")).join("\n");
    const { items } = await parseTaxonomyFile(new TextEncoder().encode(tsv).buffer);
    expect(items).toEqual(EXPECTED);
  });
});

describe("parseTaxonomyFile: codificación de los archivos de texto", () => {
  const csv = ROWS.map((row) => row.join(",")).join("\n");

  it("lee un CSV en UTF-8 sin marca BOM (el de Google Sheets) conservando las tildes", async () => {
    const { items } = await parseTaxonomyFile(new TextEncoder().encode(csv).buffer);
    expect(items).toEqual(EXPECTED);
  });

  it("lee un CSV en UTF-8 con marca BOM", async () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(csv)]);
    const { items } = await parseTaxonomyFile(bytes.buffer);
    expect(items).toEqual(EXPECTED);
  });

  it("lee un CSV en Windows-1252 (el que guarda Excel) conservando las tildes", async () => {
    const bytes = Uint8Array.from([...csv].map((char) => char.charCodeAt(0)));
    const { items } = await parseTaxonomyFile(bytes.buffer);
    expect(items).toEqual(EXPECTED);
  });
});

describe("parseTaxonomyFile: columnas y valores por defecto", () => {
  it("encuentra las columnas por su nombre aunque estén en otro orden", async () => {
    const { items } = await parseTaxonomyFile(
      toBuffer([["Descripción", "Habilidad", "Subcategoría", "Categoría"], ["Escuchar bien", "Empatía", "Clientes", "Blandas"]], "xlsx")
    );
    expect(items).toEqual([{ category: "Blandas", subcategory: "Clientes", skill: "Empatía", description: "Escuchar bien" }]);
  });

  it("no confunde 'Subcategoría' con 'Categoría' cuando va primero", async () => {
    const { items } = await parseTaxonomyFile(
      toBuffer([["Subcategoría", "Categoría", "Habilidad"], ["Equipos", "Blandas", "Liderazgo"]], "xlsx")
    );
    expect(items).toEqual([{ category: "Blandas", subcategory: "Equipos", skill: "Liderazgo", description: "" }]);
  });

  it("sin encabezados reconocibles usa el orden categoría, subcategoría, habilidad, descripción", async () => {
    const { items } = await parseTaxonomyFile(toBuffer([["a", "b", "c", "d"], ["Blandas", "Equipos", "Liderazgo", "Texto"]], "xlsx"));
    expect(items).toEqual([{ category: "Blandas", subcategory: "Equipos", skill: "Liderazgo", description: "Texto" }]);
  });

  it("no inventa valores: una fila incompleta se informa con su número y no entra en la lista", async () => {
    const { items, problems } = await parseTaxonomyFile(
      toBuffer([["Categoría", "Subcategoría", "Habilidad", "Descripción"], ["", "", "Orden", ""], ["Gestión", "", "", ""], ["Blandas", "Equipos", "Liderazgo", ""], ["", "", "", "solo descripción"]], "xlsx")
    );
    expect(items).toEqual([{ category: "Blandas", subcategory: "Equipos", skill: "Liderazgo", description: "" }]);
    expect(problems).toEqual([
      { row: 2, message: "Falta la categoría, la subcategoría." },
      { row: 3, message: "Falta la subcategoría, la habilidad." },
      { row: 5, message: "Falta la categoría, la subcategoría, la habilidad." },
    ]);
  });

  it("una habilidad repetida (sin importar mayúsculas ni espacios) se informa con las dos filas", async () => {
    const { items, problems } = await parseTaxonomyFile(toBuffer([...ROWS, ["Blandas", "Equipos", " liderazgo ", ""]], "xlsx"));
    expect(items).toEqual(EXPECTED);
    expect(problems).toEqual([{ row: 4, message: '"liderazgo" está repetida (también en la fila 2).' }]);
  });

  it("ignora las filas completamente vacías", async () => {
    const { items } = await parseTaxonomyFile(toBuffer([...ROWS, [], ["", "", ""]], "xlsx"));
    expect(items).toHaveLength(2);
  });

  it("un archivo sin contenido se reporta como vacío", async () => {
    const empty = await parseTaxonomyFile(new ArrayBuffer(0));
    expect(empty.isEmpty).toBe(true);
    expect(empty.items).toEqual([]);
  });

  it("solo encabezados: no hay registros pero el archivo no está vacío", async () => {
    const { items, isEmpty } = await parseTaxonomyFile(toBuffer([ROWS[0]], "xlsx"));
    expect(isEmpty).toBe(false);
    expect(items).toEqual([]);
  });
});

describe("parseTaxonomyFile: contenido hostil", () => {
  it("un encabezado __proto__ no contamina los objetos del sistema", async () => {
    const { items } = await parseTaxonomyFile(toBuffer([["__proto__", "constructor", "Habilidad"], ["polluted", "yes", "Liderazgo"]], "xlsx"));
    expect({}.polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, "polluted")).toBe(false);
    expect(items.length).toBeGreaterThan(0);
  });
});
