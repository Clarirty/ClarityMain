import { z } from 'zod';

import { uuidSchema } from './ids.js';

const jobTitle = z.string().trim().min(2, 'El cargo es muy corto.').max(120, 'El cargo es muy largo.');
// Ids de usuario y habilidad: uuid. Con un texto cualquiera Postgres respondía 22P02 y la API un 500.
const id = uuidSchema;
const skillIds = z.array(id).min(1, 'Selecciona al menos una habilidad.').max(50);

export const resolveSkillsSchema = z.object({ jobTitle });

// Quién aprueba sale de la sesión, no del body.
export const approveSkillsSchema = z.object({ jobTitle, skillIds });

// `userId` es el trabajador al que va dirigido el examen; quién lo crea sale de la sesión.
export const generateExamSchema = z.object({ userId: id, jobTitle, skillIds });

export const regenerateSkillSchema = z.object({ userId: id, jobTitle, skillId: id });
