import { z } from 'zod';

// Los textos se validan a fondo en validateEmailTexts (límites, una sola línea, {{datos}} que existen);
// acá solo se exige que sean texto y se acota el tamaño antes de procesarlos.
const text = z.string().max(5000);

export const emailTextsSchema = z.object({
  subject: text,
  heading: text,
  intro: text,
  outro: text.optional(),
});

// Vista previa de un borrador: cualquier campo puede faltar o estar a medio escribir.
export const emailDraftSchema = emailTextsSchema.partial();

export const testEmailSchema = z.object({
  email: z.string().trim().email('Ingresa un correo válido.').max(254),
  // El catálogo comprueba que el correo exista (404 si no).
  templateId: z.string().trim().min(1).max(60),
  // Con borrador se prueba lo que se está escribiendo; sin él, lo guardado.
  texts: emailTextsSchema.optional(),
});
