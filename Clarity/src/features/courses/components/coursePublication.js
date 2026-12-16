/** Plazo de un curso en días: vacío = sin plazo (null). Lo que no sea un número queda tal cual para mostrar el error. */
export const toDueDays = value => {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const days = Number(text);
  return Number.isFinite(days) ? days : text;
};

const isEmpty = days => days === null || days === undefined;

/** Todo curso publicado necesita plazo (`required`); un borrador puede guardarse sin él. */
export const isValidDueDays = (days, { required = false } = {}) => (isEmpty(days) ? !required : Number.isInteger(days) && days >= 1 && days <= 365);

export const dueDaysError = (days, { required = false } = {}) => {
  if (isValidDueDays(days, { required })) return '';
  return isEmpty(days) ? 'Pon el plazo para publicarlo: de 1 a 365 días.' : 'Ingresa un número entero entre 1 y 365.';
};

/** Etiqueta de cómo llega un curso publicado a las personas. */
export function assignmentModeLabel(course) {
  if (course?.status !== 'published') return '';
  if (course.visibility === 'global') return 'Sugerencia';
  if (course.unlisted) return 'No listado';
  return course.mandatory ? 'Obligatorio' : 'Sugerencia';
}

/** Un curso no listado publicado necesita al menos una persona o un grupo (solo lo comparte el admin). */
export const hasRecipients = course => !course.unlisted || course.status !== 'published'
  || (course.recipient_user_ids?.length || 0) + (course.recipient_group_ids?.length || 0) > 0;
