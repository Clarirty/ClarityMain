import path from 'path';

import ExcelJS from 'exceljs';

/**
 * Carga segura de archivos .xlsx subidos por los administradores. Un .xlsx es
 * un ZIP: ExcelJS lo descomprime entero en memoria, así que un archivo pequeño
 * puede expandirse a gigabytes. Por eso se inspecciona la cabecera del ZIP
 * (tipo, cantidad de entradas y tamaño descomprimido declarado) antes de
 * descomprimir nada, y después se acota el número de filas.
 */
export class ExcelFileError extends Error {}

export const MAX_EXCEL_ROWS = 5000;
const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 500;

const LOCAL_FILE_SIGNATURE = 0x04034b50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;
const END_RECORD_SIZE = 22;
const CENTRAL_ENTRY_SIZE = 46;

const notAnExcelFile = () => new ExcelFileError('El archivo no es un Excel (.xlsx) válido.');

function inspectZip(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < END_RECORD_SIZE || buffer.readUInt32LE(0) !== LOCAL_FILE_SIGNATURE) {
    throw notAnExcelFile();
  }

  let endRecord = -1;
  const lowestStart = Math.max(0, buffer.length - END_RECORD_SIZE - 0xffff);
  for (let index = buffer.length - END_RECORD_SIZE; index >= lowestStart; index -= 1) {
    if (buffer.readUInt32LE(index) === END_OF_CENTRAL_DIRECTORY_SIGNATURE) {
      endRecord = index;
      break;
    }
  }
  if (endRecord < 0) throw notAnExcelFile();

  const entryCount = buffer.readUInt16LE(endRecord + 10);
  if (entryCount > MAX_ZIP_ENTRIES) throw new ExcelFileError('El archivo tiene demasiados componentes internos.');

  let offset = buffer.readUInt32LE(endRecord + 16);
  let totalUncompressed = 0;
  for (let entry = 0; entry < entryCount; entry += 1) {
    if (offset + CENTRAL_ENTRY_SIZE > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL_DIRECTORY_SIGNATURE) {
      throw notAnExcelFile();
    }
    totalUncompressed += buffer.readUInt32LE(offset + 24);
    offset += CENTRAL_ENTRY_SIZE + buffer.readUInt16LE(offset + 28) + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }

  if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
    throw new ExcelFileError('El archivo es demasiado grande una vez descomprimido.');
  }
}

/** Valida y carga un .xlsx. Lanza `ExcelFileError` (mensaje apto para mostrar) si no cumple los límites. */
export async function loadWorkbook(buffer) {
  inspectZip(buffer);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  if (workbook.worksheets.some((sheet) => sheet.rowCount > MAX_EXCEL_ROWS)) {
    throw new ExcelFileError(`El archivo tiene demasiadas filas (máximo ${MAX_EXCEL_ROWS}).`);
  }
  return workbook;
}

const MAX_FILE_NAME_LENGTH = 120;

/** Nombre de archivo seguro para guardarlo en el historial: sin rutas, sin símbolos raros y acotado. */
export function sanitizeFileName(name) {
  const base = path.win32.basename(String(name ?? '').replace(/\//g, '\\'));
  const clean = base
    .replace(/[^\p{L}\p{N} ._()-]/gu, '_')
    .replace(/^\.+/, '')
    .slice(0, MAX_FILE_NAME_LENGTH)
    .trim();
  return clean || 'archivo.xlsx';
}
