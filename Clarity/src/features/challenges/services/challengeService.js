import { apiRequest } from "@/lib/apiRequest";

/**
 * Desafíos. Todo lo corrige el servidor: el navegador manda la elección y recibe lo que ya se reveló
 * (la reacción, el comentario, el resultado). Nunca recibe la clave.
 */

const learnerScope = (learner) => ({ expected_user_id: learner?.user_id, expected_company_id: learner?.company_id });

/** @returns {Promise<{learner: {user_id: string, company_id: string}, challenges: object[]}>} */
export const listChallenges = () => apiRequest("/challenges");

/** @returns {Promise<{learner: object, challenge: object}>} */
export const getChallenge = (id) => apiRequest(`/challenges/${encodeURIComponent(id)}`);

export const answerChallenge = (id, learner, { step, option }) =>
  apiRequest(`/challenges/${encodeURIComponent(id)}/answer`, { method: "POST", body: { ...learnerScope(learner), step, option } });

export const restartChallenge = (id, learner) =>
  apiRequest(`/challenges/${encodeURIComponent(id)}/restart`, { method: "POST", body: learnerScope(learner) });

// ─── Developer ──────────────────────────────────────────────

export const listManagedChallenges = () => apiRequest("/challenge-admin");

export const setChallengePublication = (id, status) =>
  apiRequest(`/challenge-admin/${encodeURIComponent(id)}/publication`, { method: "PUT", body: { status } });

/** Vista previa sin guardar: el servidor corrige la secuencia completa de respuestas. */
export const previewChallenge = (id, answers) =>
  apiRequest(`/challenge-admin/${encodeURIComponent(id)}/preview`, { method: "POST", body: { answers } });
