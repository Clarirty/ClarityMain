import { z } from 'zod';

/** Identificador uuid de cualquier registro: lo usan las rutas y servicios de cursos, aprendizaje y diagnóstico. */
export const uuidSchema = z.uuid();
