import { randomUUID } from 'node:crypto';

export const TICKET_ATTACHMENT_BUCKET = 'ticket-attachments';
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = {
  'image/png': { ext: 'png', valid: bytes => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  'image/jpeg': { ext: 'jpg', valid: bytes => bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) },
  'image/webp': { ext: 'webp', valid: bytes => bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP' },
};

const attachmentError = (status, code, message) => Object.assign(new Error(message), { status, code });

export function parseTicketAttachment(dataUrl) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(dataUrl || '');
  if (!match) throw attachmentError(400, 'INVALID_TICKET_ATTACHMENT', 'Elige una imagen PNG, JPG o WebP válida.');
  const mimeType = match[1].toLowerCase();
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > MAX_BYTES || !TYPES[mimeType].valid(bytes) || bytes.toString('base64') !== match[2]) {
    throw attachmentError(400, 'INVALID_TICKET_ATTACHMENT', 'La imagen no es válida o supera los 5 MB.');
  }
  return { bytes, mimeType, ext: TYPES[mimeType].ext };
}

export async function uploadTicketAttachment(db, dataUrl) {
  const { bytes, mimeType, ext } = parseTicketAttachment(dataUrl);
  const path = `tickets/${randomUUID()}.${ext}`;
  const { error } = await db.storage.from(TICKET_ATTACHMENT_BUCKET).upload(path, bytes, {
    contentType: mimeType, upsert: false,
  });
  if (error) throw attachmentError(503, 'TICKET_ATTACHMENT_STORAGE_ERROR', 'No pudimos guardar la imagen. Inténtalo de nuevo.');
  return path;
}

export async function readTicketAttachment(db, path) {
  const { data, error } = await db.storage.from(TICKET_ATTACHMENT_BUCKET).download(path);
  if (error || !data) throw attachmentError(503, 'TICKET_ATTACHMENT_STORAGE_ERROR', 'No pudimos abrir la imagen adjunta.');
  const bytes = Buffer.from(await data.arrayBuffer());
  const mimeType = path.endsWith('.png') ? 'image/png' : path.endsWith('.jpg') ? 'image/jpeg' : 'image/webp';
  return `data:${mimeType};base64,${bytes.toString('base64')}`;
}

export async function removeTicketAttachment(db, path) {
  if (!path) return;
  const { error } = await db.storage.from(TICKET_ATTACHMENT_BUCKET).remove([path]);
  if (error) throw error;
}
