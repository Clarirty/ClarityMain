/** Respuestas de un examen sin enviar: viven en la pestaña para poder salir y retomar. */
const storageKey = examId => `clarity_exam_answers:${examId}`;

export function loadSavedAnswers(examId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(examId)) || '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

export function saveAnswers(examId, answers) {
  try { sessionStorage.setItem(storageKey(examId), JSON.stringify(answers)); } catch { /* El progreso local es solo una comodidad. */ }
}

export function clearAnswers(examId) {
  try { sessionStorage.removeItem(storageKey(examId)); } catch { /* Nada que limpiar. */ }
}
