/**
 * Escala de color del informe (tonos suaves). Un resultado se lee igual en todo
 * el informe: rojo claro bajo 50 %, ámbar de 50 a 69 %, verde claro de 70 a
 * 84 % (cumple la meta) y verde más fuerte desde 85 %.
 */
export const THRESHOLD = 70;
export const toneOf = score => (score >= 85 ? 'great' : score >= THRESHOLD ? 'good' : score >= 50 ? 'mid' : 'low');
export const TONE_LABELS = { low: 'Menos de 50%', mid: '50 a 69%', good: '70 a 84%', great: '85% o más' };

/** Estado general en palabras, a partir del resultado del equipo. */
export const statusOf = score => (score >= THRESHOLD ? { key: 'good', label: 'En meta' } : score >= 50 ? { key: 'mid', label: 'Por mejorar' } : { key: 'low', label: 'Requiere atención' });
