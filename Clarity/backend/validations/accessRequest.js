import { z } from 'zod';

/**
 * Solicitud de acceso del formulario de la landing (src/features/leads en el front).
 * Las listas deben coincidir con las opciones del front (constants/accessRequest.js).
 */
const COMPANY_SIZES = ['1 a 50', '51 a 200', '201 a 1.000', 'Más de 1.000'];
const COUNTRIES = ['Colombia', 'México', 'Perú', 'Chile', 'Ecuador', 'Otro'];
const INTERESTS = ['Diagnóstico de competencias', 'Cursos generados con IA', 'Seguimiento y reportes', 'Varias empresas o sedes'];

const text = (max, message) => z.string(message).trim().min(1, message).max(max, 'Es demasiado largo.');
const optionalText = (max) => z.string('Debe ser texto.').trim().max(max, 'Es demasiado largo.').optional().default('');

export const accessRequestSchema = z.object({
  name: text(120, 'Escriba su nombre.'),
  role: text(120, 'Indique su cargo.'),
  email: z.string('Escriba un correo válido.').trim().toLowerCase().max(200, 'Es demasiado largo.').pipe(z.email('Escriba un correo válido.')),
  phone: optionalText(40),
  company: text(160, 'Escriba el nombre de la empresa.'),
  size: z.enum(COMPANY_SIZES, 'Elija un rango.'),
  country: z.enum(COUNTRIES, 'Elija un país.'),
  interests: z.array(z.enum(INTERESTS, 'Elija opciones de la lista.'), 'Elija opciones de la lista.').max(INTERESTS.length).optional().default([])
    .transform((items) => [...new Set(items)]),
  message: optionalText(2000),
  consent: z.literal(true, 'Necesitamos su autorización para contactarle.'),
  // Campo trampa: invisible para las personas. Si llega con algo, lo llenó un bot.
  website: z.string().max(500).optional().default(''),
});
