import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getChallenge = vi.fn();
const answerChallenge = vi.fn();
const restartChallenge = vi.fn();
const previewChallenge = vi.fn();
vi.mock("../../services/challengeService", () => ({
  getChallenge: (...args) => getChallenge(...args),
  answerChallenge: (...args) => answerChallenge(...args),
  restartChallenge: (...args) => restartChallenge(...args),
  previewChallenge: (...args) => previewChallenge(...args),
}));

import ChallengePlayer from "./ChallengePlayer";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const LEARNER = { user_id: "u1", company_id: "c1" };
const OPTIONS = [{ id: "a", text: "Otra vez tarde." }, { id: "b", text: "Acordemos una fecha que sí puedas cumplir." }];
const NO_PROGRESS = { status: "new", runs: 0, first_score: null, best_score: null, completed_at: null };

const detail = (view, progress = NO_PROGRESS) => ({
  id: "el-informe", engine: "scene", title: "El informe que nunca llega", competency: "Comunicación asertiva",
  format: "Escena simulada", level: "Medio", minutes: 5, intro: "Andrés se retrasa otra vez.",
  tasks: ["Responde cada mensaje."], evaluates: ["Expresar el impacto"], progress, view,
});
const sceneView = (overrides = {}) => ({
  channel: "Chat del equipo", participants: "Marcela y Andrés", note: null, steps_total: 2,
  target_label: "Asertivo", target_count: 0, transcript: [],
  current: { step: 0, who: "Andrés · colega", message: "Te paso los datos mañana, ¿va?", options: OPTIONS },
  result: null, ...overrides,
});
const turn = { step: 0, who: "Andrés · colega", message: "Te paso los datos mañana, ¿va?", answer: OPTIONS[1].text, reply: "Tienes razón.", coach: { tone: "ok", label: "Asertivo", text: "Describes el hecho y pides algo concreto." } };
const finished = sceneView({
  target_count: 2, transcript: [turn, { ...turn, step: 1 }], current: null,
  result: { score: 100, verdict: { label: "Asertivo", text: "Eso es lo que buscamos." }, counts: [{ style: "asertivo", label: "Asertivo", tone: "ok", count: 2 }] },
});

let root;
let container;
const onExit = vi.fn();
// El reproductor es un portal a pantalla completa: se lee desde el documento.
const text = () => document.body.textContent;
const button = (label) => [...document.body.querySelectorAll("button")].find((item) => item.textContent.includes(label));
const render = async (props) => {
  await act(async () => { root.render(<ChallengePlayer challengeId="el-informe" onExit={onExit} {...props} />); });
};
const click = async (label) => { await act(async () => { button(label).click(); }); };

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  [getChallenge, answerChallenge, restartChallenge, previewChallenge, onExit].forEach((mock) => mock.mockReset());
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ChallengePlayer", () => {
  it("muestra el enunciado y el paso actual; la respuesta la corrige el servidor y se ve su comentario", async () => {
    getChallenge.mockResolvedValue({ learner: LEARNER, challenge: detail(sceneView()) });
    answerChallenge.mockResolvedValue({ learner: LEARNER, challenge: detail(sceneView({ target_count: 1, transcript: [turn], current: { step: 1, who: "Marcela · jefa", message: "¿Qué pasó?", options: OPTIONS } }), { ...NO_PROGRESS, status: "in_progress" }) });
    await render();

    expect(text()).toContain("El informe que nunca llega");
    expect(text()).toContain("Responde cada mensaje."); // portada antes de empezar
    await click("Comenzar");
    expect(text()).toContain("Escena 1 de 2");
    await click("Acordemos una fecha");

    expect(answerChallenge).toHaveBeenCalledWith("el-informe", LEARNER, { step: 0, option: "b" });
    expect(text()).toContain("Describes el hecho y pides algo concreto.");
    expect(text()).toContain("Tienes razón.");
    expect(text()).toContain("¿Qué pasó?");
    expect(text()).toContain("Escena 2 de 2");
  });

  it("al terminar muestra el estilo, los puntajes y deja repetir la escena", async () => {
    getChallenge.mockResolvedValue({ learner: LEARNER, challenge: detail(finished, { status: "completed", runs: 1, first_score: 50, best_score: 100, completed_at: "2026-11-30" }) });
    restartChallenge.mockResolvedValue({ learner: LEARNER, challenge: detail(sceneView(), { status: "completed", runs: 1, first_score: 50, best_score: 100, completed_at: "2026-11-30" }) });
    await render();

    expect(text()).toContain("Tu estilo predominante");
    expect(text()).toContain("Eso es lo que buscamos.");
    expect(text()).toContain("Primer intento50");
    expect(text()).toContain("Mejor puntaje100");
    expect(text()).not.toContain("Elige tu respuesta");

    await click("Repetir");
    expect(restartChallenge).toHaveBeenCalledWith("el-informe", LEARNER);
    expect(text()).toContain("Elige tu respuesta");
  });

  it("si el servidor rechaza la respuesta, lo dice sin perder lo que se ve", async () => {
    getChallenge.mockResolvedValue({ learner: LEARNER, challenge: detail(sceneView()) });
    answerChallenge.mockRejectedValue(new Error("Tu avance en este desafío cambió en otra pestaña. Recarga la página para continuar."));
    await render();
    await click("Comenzar");
    await click("Otra vez tarde.");
    expect(text()).toContain("cambió en otra pestaña");
    expect(text()).toContain("Te paso los datos mañana");
  });

  it("en vista previa avisa que no se guarda y vuelve a corregir la secuencia completa", async () => {
    previewChallenge.mockResolvedValueOnce({ challenge: detail(sceneView()) })
      .mockResolvedValueOnce({ challenge: detail(sceneView({ transcript: [turn], current: { step: 1, who: "Marcela · jefa", message: "¿Qué pasó?", options: OPTIONS } })) })
      .mockResolvedValueOnce({ challenge: detail(finished) });
    await render({ mode: "preview" });

    expect(text()).toContain("Vista previa");
    expect(previewChallenge).toHaveBeenLastCalledWith("el-informe", []);
    await click("Comenzar");
    await click("Acordemos una fecha");
    await click("Otra vez tarde.");
    expect(previewChallenge).toHaveBeenLastCalledWith("el-informe", [{ step: 0, option: "b" }, { step: 1, option: "a" }]);
    expect(getChallenge).not.toHaveBeenCalled();
    expect(answerChallenge).not.toHaveBeenCalled();
  });

  it("si no se puede cargar, ofrece volver o reintentar", async () => {
    getChallenge.mockRejectedValueOnce(new Error("Este desafío ya no está disponible."));
    await render();
    expect(text()).toContain("Este desafío ya no está disponible.");
    await click("Volver a Desafíos");
    expect(onExit).toHaveBeenCalled();
  });
});
