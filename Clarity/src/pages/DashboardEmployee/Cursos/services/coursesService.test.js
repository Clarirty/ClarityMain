import { beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("@/lib/apiRequest", () => ({ apiRequest: (...args) => apiRequest(...args) }));

import { completeLearningBlock, saveLearningPosition, submitLearningQuiz } from "./coursesService";

const learner = { user_id: "u1", company_id: "c1" };
const scope = { expected_user_id: "u1", expected_company_id: "c1" };

beforeEach(() => apiRequest.mockReset().mockResolvedValue({}));

describe("avance de cursos: el navegador pide, el servidor registra", () => {
  it("completar un bloque llama a su ruta, con el id codificado y sin declarar qué se completó", async () => {
    await completeLearningBlock("e1", "bloque con espacio/1", learner);
    expect(apiRequest).toHaveBeenCalledWith("/learning/enrollments/e1/blocks/bloque%20con%20espacio%2F1/complete", { method: "POST", body: scope });
  });

  it("completar un bloque puede recordar en la misma llamada a qué módulo pasa", async () => {
    await completeLearningBlock("e1", "b1", learner, "b2");
    expect(apiRequest).toHaveBeenCalledWith("/learning/enrollments/e1/blocks/b1/complete", { method: "POST", body: { next_block_id: "b2", ...scope } });
  });

  it("calificar un quiz manda solo las respuestas elegidas", async () => {
    await submitLearningQuiz("e1", "q1", [1, 0], learner);
    expect(apiRequest).toHaveBeenCalledWith("/learning/enrollments/e1/blocks/q1/quiz", { method: "POST", body: { answers: [1, 0], ...scope } });
  });

  it("guardar la posición manda solo el último módulo visto", async () => {
    await saveLearningPosition("e1", "b2", learner);
    expect(apiRequest).toHaveBeenCalledWith("/learning/enrollments/e1/progress", { method: "PATCH", body: { last_block_id: "b2", ...scope } });
  });
});
