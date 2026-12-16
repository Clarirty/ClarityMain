const cell = (row, index, fallbackIndex) => String(row[index !== -1 ? index : fallbackIndex] ?? "").trim();
const keyOf = (name) => name.trim().toLowerCase();

// Firmas de los formatos binarios: .xlsx es un ZIP ("PK") y .xls antiguo un OLE (D0 CF).
const isBinaryWorkbook = (bytes) => (bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf);

/**
 * La librería lee un CSV/TSV sin marca BOM como Windows-1252, así que un
 * archivo UTF-8 (el de Google Sheets, por ejemplo) mostraba "TÃ©cnicas". Si el
 * texto es UTF-8 válido se decodifica aquí; si no, se deja a la librería, que
 * lo lee bien como Windows-1252 (el CSV que guarda Excel).
 */
function readWorkbook(XLSX, bytes) {
  if (!isBinaryWorkbook(bytes)) {
    try {
      return XLSX.read(new TextDecoder("utf-8", { fatal: true }).decode(bytes), { type: "string" });
    } catch {
      // No es UTF-8: se lee con la detección de la librería.
    }
  }
  return XLSX.read(bytes, { type: "array" });
}

const MISSING = [
  ["category", "la categoría"],
  ["subcategory", "la subcategoría"],
  ["skill", "la habilidad"],
];

/**
 * Lee la taxonomía final de un archivo (.xlsx, .xls, .csv, .tsv). La primera
 * fila son los encabezados: las columnas se buscan por nombre y, si no se
 * reconocen, se usa el orden categoría, subcategoría, habilidad, descripción.
 *
 * No inventa valores: una fila a la que le falta la categoría, la subcategoría
 * o la habilidad, o una habilidad repetida (sin importar mayúsculas ni
 * espacios), se informa en `problems` con su número de fila para corregirla en
 * el archivo. La descripción es opcional.
 *
 * La librería se carga solo al leer un archivo: no forma parte del paquete
 * inicial de la aplicación.
 *
 * @returns {{ items: Array<{category, subcategory, skill, description}>, problems: Array<{row, message}>, isEmpty: boolean }}
 */
export async function parseTaxonomyFile(arrayBuffer) {
  if (!arrayBuffer || arrayBuffer.byteLength === 0) return { items: [], problems: [], isEmpty: true };

  const XLSX = await import("xlsx");
  const workbook = readWorkbook(XLSX, new Uint8Array(arrayBuffer));
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
  if (!rows || rows.length === 0) return { items: [], problems: [], isEmpty: true };

  const headers = (rows[0] || []).map((header) => String(header).trim().toLowerCase());
  // "subcategoría" también contiene "categor": se excluye para no confundir las dos columnas.
  const categoryIndex = headers.findIndex((h) => !h.includes("sub") && (h.includes("categor") || h.includes("cat")));
  const subcategoryIndex = headers.findIndex((h) => h.includes("subcategor") || h.includes("subcat"));
  const skillIndex = headers.findIndex((h) => h.includes("habilidad") || h.includes("skill") || h.includes("nombre"));
  const descriptionIndex = headers.findIndex((h) => h.includes("descripc") || h.includes("desc"));

  const items = [];
  const problems = [];
  const firstRowOf = new Map();
  rows.slice(1).forEach((row, index) => {
    const rowNumber = index + 2; // como la ve la persona en la hoja (la 1 son los encabezados)
    if (!row || row.length === 0) return;

    const item = {
      category: cell(row, categoryIndex, 0),
      subcategory: cell(row, subcategoryIndex, 1),
      skill: cell(row, skillIndex, 2),
      description: cell(row, descriptionIndex, 3),
    };
    if (!item.category && !item.subcategory && !item.skill && !item.description) return;

    const missing = MISSING.filter(([field]) => !item[field]).map(([, label]) => label);
    if (missing.length) {
      problems.push({ row: rowNumber, message: `Falta ${missing.join(", ")}.` });
      return;
    }
    const firstRow = firstRowOf.get(keyOf(item.skill));
    if (firstRow) {
      problems.push({ row: rowNumber, message: `"${item.skill}" está repetida (también en la fila ${firstRow}).` });
      return;
    }
    firstRowOf.set(keyOf(item.skill), rowNumber);
    items.push(item);
  });

  return { items, problems, isEmpty: false };
}
