/** «1 dic»: fecha corta de una ficha. */
export const shortDate = value => (value ? new Date(value).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', '').replace(' de ', ' ') : '');

/** Estado de la versión más reciente de una ficha, como badge. */
export const fichaState = ficha => {
  const latest = ficha.versions?.[0];
  if (latest?.completedAt) return { key: 'done', label: 'Completado', variant: 'success', date: shortDate(latest.completedAt), score: latest.percentage };
  if (ficha.status === 'approved') return { key: 'pending', label: 'Pendiente', variant: 'warning', date: `Enviado ${shortDate(latest?.createdAt || ficha.createdAt)}` };
  return { key: 'draft', label: 'En preparación', variant: 'neutral', date: shortDate(latest?.createdAt || ficha.createdAt) };
};
