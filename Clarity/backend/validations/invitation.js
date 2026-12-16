import { z } from 'zod';

import { MAX_POSITION_NAME_LENGTH, cleanPositionName } from '../utils/positionKey.js';

// Cargo: espacios colapsados y con el mismo largo máximo que el catálogo de cargos.
const cargoField = z
  .string()
  .transform(cleanPositionName)
  .pipe(z.string().min(1, 'Ingresa el cargo').max(MAX_POSITION_NAME_LENGTH, `El cargo admite hasta ${MAX_POSITION_NAME_LENGTH} caracteres`));

export const inviteUserSchema = z.object({
  cedula: z.string().trim().min(1, 'Ingresa la cédula'),
  name: z.string().trim().min(1, 'Ingresa el nombre de la persona'),
  cargo: cargoField,
  email: z.string().trim().toLowerCase().email('Ingresa un correo electrónico válido'),
  organizationId: z.string().min(1, 'Selecciona una empresa'),
});

export const inviteAdminSchema = z.object({
  name: z.string().trim().min(1, 'Ingresa el nombre de la persona'),
  email: z.string().trim().toLowerCase().email('Ingresa un correo electrónico válido'),
});
