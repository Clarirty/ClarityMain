import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("@/lib/apiRequest", () => ({ apiRequest: (...args) => apiRequest(...args) }));

import Evaluaciones from "./Evaluaciones";
import { getPending, toExamCard } from "./services/evaluacionesService";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
beforeEach(() => { container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); apiRequest.mockReset(); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

const respond = (pending, results = []) => apiRequest.mockImplementation(async (path) => (path === "/diagnostic/pending" ? pending : { results }));
const past = { id: "r1", version: 1, completedAt: "2026-09-15T12:00:00.000Z", percentage: 70, bySkill: [] };
const show = async () => { await act(async () => root.render(<Evaluaciones />)); await act(async () => {}); };

describe("Evaluaciones: estados del examen", () => {
  it("si le corresponde un examen que aún se prepara, lo dice en vez de «Todo al día»", async () => {
    respond({ exam: null, state: "preparing", dueDays: 7 });
    await show();
    expect(container.textContent).toContain("Estamos preparando tu examen");
    expect(container.textContent).not.toContain("Todo al día");
  });

  it("sin nada pendiente y con historial muestra «Todo al día»", async () => {
    respond({ exam: null, state: "none", dueDays: null }, [past]);
    await show();
    expect(container.textContent).toContain("Todo al día");
  });

  it("sin examen ni historial dice que aún no hay evaluaciones", async () => {
    respond({ exam: null, state: "none", dueDays: null });
    await show();
    expect(container.textContent).toContain("Aún no tienes evaluaciones");
  });

  it("si solo falla el historial, avisa y deja responder el examen", async () => {
    apiRequest.mockImplementation(async (path) => {
      if (path === "/diagnostic/pending") return { exam: { id: "e2", version: 1, jobTitle: "Analista", dueAt: null, questions: [{ id: "q1", question: "P", options: ["a", "b"] }] } };
      throw new Error("Sin conexión.");
    });
    await show();
    expect(container.textContent).toContain("No pudimos cargar tu historial");
    expect(container.textContent).toContain("Empezar");
  });

  it("salir del examen pide confirmación y al volver dice «En curso»", async () => {
    respond({ exam: { id: "e3", version: 1, jobTitle: "Analista", dueAt: null, questions: [{ id: "q1", question: "P1", options: ["a", "b"] }, { id: "q2", question: "P2", options: ["a", "b"] }] } });
    await show();
    const click = async (match) => { const button = [...document.body.querySelectorAll("button")].find(match); await act(async () => button.click()); await act(async () => {}); };
    await click((b) => b.textContent === "Empezar");
    await click((b) => b.getAttribute("role") === "radio");
    await click((b) => b.getAttribute("aria-label") === "Salir de la evaluación");
    expect(document.body.textContent).toContain("¿Salir por ahora?");
    await click((b) => b.textContent === "Salir");
    expect(container.textContent).toContain("Vas en 1 de 2");
    sessionStorage.clear();
  });

  it("con examen listo muestra la tarjeta con su fecha límite", async () => {
    respond({ exam: { id: "e1", version: 1, jobTitle: "Analista", dueAt: "2026-12-10T12:00:00.000Z", questions: [{ id: "q1", question: "P", options: ["a", "b"] }] }, state: "ready", dueDays: 7 });
    await show();
    expect(container.textContent).toContain("Examen diagnóstico: Analista");
    expect(container.textContent).toContain("Antes del");
  });
});

describe("servicio de evaluaciones", () => {
  it("getPending conserva la forma antigua del servidor (solo { exam }) y deriva el estado", async () => {
    apiRequest.mockResolvedValue({ exam: null });
    expect(await getPending()).toEqual({ exam: null, state: "none", dueDays: null });
    apiRequest.mockResolvedValue({ exam: { id: "e" } });
    expect((await getPending()).state).toBe("ready");
  });

  it("toExamCard no inventa fecha límite si no hay", () => {
    expect(toExamCard({ id: "e", jobTitle: "X", questions: [], dueAt: null }).dueText).toBeNull();
  });
});
