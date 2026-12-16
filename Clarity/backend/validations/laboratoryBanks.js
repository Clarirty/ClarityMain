import { z } from 'zod';

// El servicio vuelve a validar el motivo (largo y sin correos); aquí solo se acota lo que entra.
const reason = z.string().max(400, 'El motivo es muy largo.');
const positionKey = z.string().trim().min(1).max(120);

/** Sin `positionKeys` se piden todos los cargos de la planta. */
export const generateBanksSchema = z.object({ positionKeys: z.array(positionKey).min(1).max(200).optional() }).strict();

export const reasonSchema = z.object({ reason }).strict();

/** Regenerar un banco que ya falló no necesita motivo. */
export const optionalReasonSchema = z.object({ reason: reason.optional() }).strict();

export const autoPublishSchema = z.object({ enabled: z.boolean(), reason: reason.optional() }).strict();
