import { z } from 'zod';

export const createCompanySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(200, 'El nombre es demasiado largo'),
  adminName: z
    .string()
    .trim()
    .min(2, 'Ingresa el nombre del responsable')
    .max(200, 'El nombre es demasiado largo'),
  adminEmail: z.string().trim().toLowerCase().email('Ingresa un correo válido'),
});
