import { z } from 'zod';

const jobTitle = z.string().trim().min(2, 'El cargo es muy corto.').max(120, 'El cargo es muy largo.');
const id = z.string().trim().min(1).max(64);
const skillIds = z.array(id).min(1, 'Selecciona al menos una habilidad.').max(50);

export const resolveSkillsSchema = z.object({ jobTitle });

// Quién aprueba sale de la sesión, no del body.
export const approveSkillsSchema = z.object({ jobTitle, skillIds });

// `userId` es el trabajador al que va dirigido el examen; quién lo crea sale de la sesión.
export const generateExamSchema = z.object({ userId: id, jobTitle, skillIds });

export const regenerateSkillSchema = z.object({ userId: id, jobTitle, skillId: id });
