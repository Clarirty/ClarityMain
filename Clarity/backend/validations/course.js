import { z } from 'zod';
import { looseCourseBlock } from '../services/coursePolicy.js';

export const COURSE_STATUSES = ['draft', 'published', 'archived'];
export const COURSE_LEVELS = ['beginner', 'intermediate', 'advanced'];

// Los campos que no se listan aquí pasan tal cual: el servicio decide cuáles guarda.
// Acá se acotan los que pueden romper algo.
export const courseSchema = z
  .object({
    title: z.string().trim().min(1, 'El título es obligatorio.').max(100, 'El título admite hasta 100 caracteres.'),
    description: z.string().trim().max(300, 'La descripción admite hasta 300 caracteres.').nullish(),
    status: z.enum(COURSE_STATUSES).optional(),
    // Mismos límites que las columnas de `courses` (db/schema/05_courses.sql): antes pasaban sin validar y un valor
    // fuera de rango llegaba a la base y volvía como un 500 genérico.
    level: z.union([z.enum(COURSE_LEVELS), z.literal('')]).nullish(),
    version: z.string().trim().max(20, 'La versión admite hasta 20 caracteres.').nullish(),
    duration_hours: z.coerce.number().finite().min(0, 'La duración no puede ser negativa.').max(9999.99, 'La duración máxima es 9999.99 horas.').nullish(),
    // La portada es una imagen (data:image/…) o una dirección http(s); nunca `javascript:` ni otros esquemas.
    thumbnail_url: z.string().max(7_000_000, 'La portada es demasiado grande.')
      .refine(v => v === '' || /^(https?:\/\/|data:image\/)/i.test(v), 'La portada debe ser una imagen o una dirección http(s).').nullish(),
    competencies: z.array(z.string().trim().min(1).max(120)).max(3).optional(),
    content_blocks: z.array(looseCourseBlock).max(500).optional(),
    // Plazo para completarlo desde que se asigna (lo define quien crea el curso). null = no vence. Script 0037.
    due_days: z.number().int().min(1, 'El plazo va de 1 a 365 días.').max(365, 'El plazo va de 1 a 365 días.').nullable().optional(),
  })
  .passthrough();

export const courseStatusSchema = z.object({ status: z.enum(COURSE_STATUSES) });

export const courseReviewSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    notes: z.string().trim().max(500, 'El motivo admite hasta 500 caracteres.').optional(),
  })
  .refine((value) => value.decision !== 'rejected' || Boolean(value.notes), {
    path: ['notes'],
    message: 'Explica el motivo del rechazo para que el proveedor pueda corregirlo.',
  });

export const courseContentSchema = z.object({ content_blocks: z.array(looseCourseBlock).max(500) });

const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export const uploadImageSchema = z.object({
  courseId: z.string().regex(/^[\w-]{1,64}$/, 'Identificador de curso inválido.').optional(),
  type: z.enum(['cover', 'content']).optional(),
  fileData: z.string().min(1, 'La imagen es obligatoria.'),
  fileName: z.string().max(200).optional(),
  mimeType: z.enum(IMAGE_MIME_TYPES).optional(),
});
