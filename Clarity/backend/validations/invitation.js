import { z } from 'zod';

import { MAX_POSITION_NAME_LENGTH, cleanPositionName } from '../utils/positionKey.js';

// Cargo: espacios colapsados y con el mismo largo máximo que el catálogo de cargos.
const cargoField = z
  .string()
  .transform(cleanPositionName)
  .pipe(z.string().min(1, 'Ingresa el cargo').max(MAX_POSITION_NAME_LENGTH, `El cargo admite hasta ${MAX_POSITION_NAME_LENGTH} caracteres`));

export const inviteUserSchema = z.object({
  // Mismos topes que company_roster / user_invitations: antes el límite lo ponía la base y llegaba como un error genérico.
  cedula: z.string().trim().min(1, 'Ingresa la cédula').max(40, 'La cédula admite hasta 40 caracteres'),
  name: z.string().trim().min(1, 'Ingresa el nombre de la persona').max(200, 'El nombre admite hasta 200 caracteres'),
  cargo: cargoField,
  email: z.string().trim().toLowerCase().email('Ingresa un correo electrónico válido').max(320, 'El correo admite hasta 320 caracteres'),
  organizationId: z.string().min(1, 'Selecciona una empresa'),
});

export const inviteAdminSchema = z.object({
  name: z.string().trim().min(1, 'Ingresa el nombre de la persona').max(200, 'El nombre admite hasta 200 caracteres'),
  email: z.string().trim().toLowerCase().email('Ingresa un correo electrónico válido').max(320, 'El correo admite hasta 320 caracteres'),
});
