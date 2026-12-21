import { z } from 'zod';

export const TICKET_STATUSES = ['pending', 'in_progress', 'resolved', 'closed'];

// La captura llega como datos temporales y el servidor la mueve a Storage privado.
// No se aceptan URLs de terceros ni del bucket público de cursos.
const IMAGE_DATA_URL = /^data:image\/(png|jpeg|webp);base64,/i;
const MAX_ATTACHMENT_LENGTH = 7_100_000; // 5 MB en base64 más el encabezado

export const createTicketSchema = z.object({
  title: z.string().trim().min(1, 'El título es obligatorio.').max(200, 'El título es muy largo.'),
  description: z.string().trim().min(1, 'La descripción es obligatoria.').max(5000, 'La descripción es muy larga.'),
  priority: z.string().trim().max(50).optional(),
  category: z.string().trim().max(50).optional(),
  // Solo el equipo de Clarity la envía; vacía significa "la de quien crea el ticket".
  company_id: z.union([z.literal(''), z.uuid()]).optional(),
  attachment_url: z
    .string()
    .max(MAX_ATTACHMENT_LENGTH)
    .refine((value) => value === '' || IMAGE_DATA_URL.test(value), 'El adjunto no es válido.')
    .optional(),
});

export const ticketActivitySchema = z.object({
  // 2000, igual que el servicio y el formulario (antes el esquema admitía 5000 y el servicio lo rechazaba).
  content: z.string().trim().min(1, 'El mensaje es obligatorio.').max(2000, 'El mensaje es muy largo.'),
  type: z.string().trim().max(30).optional(),
  user_id: z.string().trim().max(64).optional(),
});

export const ticketStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES, { error: 'Estado inválido.' }),
});
