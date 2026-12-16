import { apiRequest } from "@/lib/apiRequest";

/**
 * Racha de práctica. El servidor la calcula con lo que ya quedó registrado (bloques de curso completados, quizzes
 * aprobados y desafíos terminados); el navegador solo la muestra.
 */

/** @returns {Promise<{ today: string, practiced_today: boolean, current: number, longest: number, at_risk: boolean, week: object[] }>} */
export const getStreak = () => apiRequest("/streak");

/** Evento que avisa que la persona acaba de practicar (avanzó en un curso o terminó un desafío). */
export const PRACTICE_EVENT = "clarity:practice";

export const notifyPractice = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(PRACTICE_EVENT));
};
