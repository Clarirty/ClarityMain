import { isValidDueDays } from '../../../coursePublication';
import { pieceIssue } from '../StepContent/pieceInfo';

/** Lo que el servidor exige para recibir un curso de proveedor en revisión. */
export const reviewChecks = (data) => [
  ['Título', Boolean(data.title.trim())],
  ['Descripción corta', Boolean(data.description.trim())],
  ['Al menos una competencia', data.competencies.length >= 1 && data.competencies.length <= 3],
  ['Piezas completas', data.content_blocks.length > 0 && !data.content_blocks.some(pieceIssue)],
  ['Plazo para completarlo', isValidDueDays(data.due_days, { required: true })],
];
