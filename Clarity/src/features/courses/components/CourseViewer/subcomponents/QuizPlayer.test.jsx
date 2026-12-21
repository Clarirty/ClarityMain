import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import QuizPlayer from "./QuizPlayer";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

const quiz = {
  questions: [
    { question: "¿Uno?", options: ["a", "b", "c"], correctIndex: 1 },
    { question: "¿Dos?", options: ["x", "y"], correctIndex: 0 },
  ],
};
// Lo que recibe quien estudia: sin la respuesta correcta.
const hidden = { questions: quiz.questions.map(({ question, options }) => ({ question, options })) };

const buttonByText = (text) => [...container.querySelectorAll("button")].find((button) => button.textContent.includes(text));
const options = () => container.querySelectorAll(".quiz-option-card");

async function render(props) {
  await act(async () => root.render(<QuizPlayer {...props} />));
}

// Recorre el quiz: elige una opción por pregunta y avanza hasta finalizar.
async function answer(choices) {
  await act(async () => buttonByText("Comenzar").click());
  for (let index = 0; index < choices.length; index += 1) {
    await act(async () => options()[choices[index]].click());
    await act(async () => buttonByText(index < choices.length - 1 ? "Siguiente pregunta" : "Finalizar").click());
  }
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("QuizPlayer: vista previa (sin servidor)", () => {
  it("califica con la respuesta correcta del curso y avisa si aprobó", async () => {
    const onComplete = vi.fn();
    await render({ quizData: quiz, onComplete });
    await answer([1, 0]);
    expect(container.textContent).toContain("100%");
    expect(onComplete).toHaveBeenCalledWith({ passed: true });
  });

  it("con respuestas equivocadas muestra que no superó la prueba", async () => {
    const onComplete = vi.fn();
    await render({ quizData: quiz, onComplete });
    await answer([0, 1]);
    expect(container.textContent).toContain("Prueba No Superada");
    expect(onComplete).toHaveBeenCalledWith({ passed: false });
  });
});

describe("QuizPlayer: calificación en el servidor", () => {
  it("manda las respuestas al servidor y muestra lo que él responde, sin conocer la respuesta correcta", async () => {
    const onGrade = vi.fn().mockResolvedValue({ total: 2, passed: false, results: null });
    const onComplete = vi.fn();
    await render({ quizData: hidden, onGrade, onComplete });
    await answer([1, 1]);
    expect(onGrade).toHaveBeenCalledWith([1, 1]);
    expect(container.textContent).toContain("Prueba No Superada");
    // Al no aprobar no se muestra cuántas acertó: ni porcentaje ni conteo.
    expect(container.textContent).not.toMatch(/d+ de d+ respuestas correctas/);
    expect(container.querySelector(".score-number")).toBeNull();
    expect(container.textContent).toContain("Necesitas al menos 70%");
    // Al no aprobar el servidor no dice qué preguntas fallaste: no se marca ninguna como correcta o incorrecta.
    expect(container.querySelectorAll(".breakdown-item.correct, .breakdown-item.incorrect")).toHaveLength(0);
    expect(container.textContent).toContain("Cuando apruebes verás cuáles respondiste bien");
    expect(onComplete).toHaveBeenCalledWith({ passed: false });
  });

  it("si el servidor aprueba, avisa que aprobó", async () => {
    const onGrade = vi.fn().mockResolvedValue({ correct: 2, total: 2, percentage: 100, passed: true, results: [true, true] });
    const onComplete = vi.fn();
    await render({ quizData: hidden, onGrade, onComplete });
    await answer([1, 0]);
    expect(container.textContent).toContain("Evaluación Superada");
    expect(container.querySelectorAll(".breakdown-item.correct")).toHaveLength(2);
    expect(onComplete).toHaveBeenCalledWith({ passed: true });
  });

  it("dos clics seguidos en finalizar mandan un solo intento", async () => {
    let finish;
    const onGrade = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    await render({ quizData: hidden, onGrade });
    await act(async () => buttonByText("Comenzar").click());
    await act(async () => options()[0].click());
    await act(async () => buttonByText("Siguiente pregunta").click());
    await act(async () => options()[1].click());
    const last = buttonByText("Finalizar");
    await act(async () => {
      last.click();
      last.click();
    });
    expect(onGrade).toHaveBeenCalledTimes(1);
    await act(async () => finish({ total: 2, passed: false, results: null }));
  });

  it("si el servidor rechaza el intento muestra el aviso y deja volver a intentar sin perder las respuestas", async () => {
    const onGrade = vi.fn().mockRejectedValueOnce(new Error("Hiciste varios intentos seguidos."))
      .mockResolvedValueOnce({ correct: 2, total: 2, percentage: 100, passed: true, results: [true, true] });
    await render({ quizData: hidden, onGrade });
    await answer([1, 0]);
    expect(container.textContent).toContain("Hiciste varios intentos seguidos.");
    expect(container.textContent).not.toContain("Evaluación Superada");
    await act(async () => buttonByText("Finalizar").click());
    expect(onGrade).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Evaluación Superada");
  });
});

describe("QuizPlayer sin preguntas", () => {
  it.each([[{ questions: [] }], [{}], [undefined]])("avisa que no hay preguntas en vez de romperse o inventar una (%j)", async (quizData) => {
    await render({ quizData });
    expect(container.textContent).toContain("aún no tiene preguntas");
    expect(buttonByText("Comenzar")).toBeUndefined();
  });
});
