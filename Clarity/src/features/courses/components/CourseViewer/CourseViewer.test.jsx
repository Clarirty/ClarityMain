import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/feedback";
import CourseViewer from "./CourseViewer";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

const course = {
  title: "Curso de prueba",
  duration_hours: 1,
  competencies: [],
  content_blocks: [
    { id: "b1", order: 1, type: "rich_text", data: { text: "<p>Primero</p>" } },
    { id: "b2", order: 2, type: "rich_text", data: { text: "<p>Segundo</p>" } },
    { id: "q1", order: 3, type: "quiz", data: { questions: [{ question: "¿Uno?", options: ["a", "b"] }] } },
  ],
};

const buttonByText = (text) => [...document.body.querySelectorAll("button")].find((button) => button.textContent.includes(text));
const lessonText = () => document.body.querySelector(".lesson-player__text-content")?.textContent ?? "";

async function render(props) {
  await act(async () => root.render(<ToastProvider><CourseViewer course={course} onBack={() => {}} {...props} /></ToastProvider>));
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

describe("CourseViewer: vista previa (sin servidor)", () => {
  it("avanza de módulo y marca lo visto sin pedir nada a nadie", async () => {
    await render({});
    expect(lessonText()).toBe("Primero");
    await act(async () => buttonByText("Siguiente").click());
    expect(lessonText()).toBe("Segundo");
  });

  it("si es una vista previa del usuario pide inscripción y no simula avance guardado", async () => {
    const onStartCourse = vi.fn();
    await render({ onStartCourse });
    expect(document.body.textContent).toContain("Inscríbete para guardar tu avance");
    expect(buttonByText("Completar curso")).toBeUndefined();
    expect(document.body.querySelectorAll(".course-index__item")[2].disabled).toBe(true);
    expect(document.body.querySelector(".course-index__progress-fill").style.width).toBe("0%");
    await act(async () => buttonByText("Inscribirme y comenzar").click());
    expect(onStartCourse).toHaveBeenCalledTimes(1);
  });
});

describe("CourseViewer: estudio con el servidor", () => {
  it("desbloquea solo el siguiente módulo tras guardar el anterior", async () => {
    const onCompleteBlock = vi.fn().mockResolvedValue({ status: "in_progress", progress: { completed_block_ids: ["b1"], last_block_id: "b2" } });
    await render({ onCompleteBlock });
    const items = document.body.querySelectorAll(".course-index__item");
    expect(items[0].disabled).toBe(false);
    expect(items[1].disabled).toBe(true);
    expect(items[2].disabled).toBe(true);
    await act(async () => items[2].click());
    expect(lessonText()).toBe("Primero");
    await act(async () => buttonByText("Siguiente").click());
    expect(items[1].disabled).toBe(false);
    expect(items[2].disabled).toBe(true);
    expect(lessonText()).toBe("Segundo");
    expect(parseFloat(document.body.querySelector(".course-index__progress-fill").style.width)).toBeCloseTo(100 / 3);
  });

  it("celebra el último bloque solo después de guardarlo y ofrece volver a Inicio", async () => {
    const onGoHome = vi.fn();
    const lastBlockCourse = { ...course, content_blocks: [course.content_blocks[0]] };
    const onCompleteBlock = vi.fn().mockResolvedValue({ status: "completed" });
    await render({ course: lastBlockCourse, onCompleteBlock, onGoHome });
    expect(document.body.textContent).not.toContain("¡Curso completado!");
    await act(async () => buttonByText("Completar curso").click());
    expect(onCompleteBlock).toHaveBeenCalledWith("b1", "b1");
    expect(document.body.textContent).toContain("¡Curso completado!");
    expect(document.body.querySelector(".course-index__progress-fill").style.width).toBe("100%");
    await act(async () => buttonByText("Volver a Inicio").click());
    expect(onGoHome).toHaveBeenCalledTimes(1);
  });

  it("si falla guardar el último bloque no celebra el curso", async () => {
    const lastBlockCourse = { ...course, content_blocks: [course.content_blocks[0]] };
    await render({ course: lastBlockCourse, onCompleteBlock: vi.fn().mockRejectedValue(new Error("Sin conexión")) });
    await act(async () => buttonByText("Completar curso").click());
    expect(document.body.textContent).not.toContain("¡Curso completado!");
    expect(document.body.querySelector(".course-index__progress-fill").style.width).toBe("0%");
  });

  it("cada módulo se completa en el servidor antes de avanzar y se recuerda la posición", async () => {
    const onCompleteBlock = vi.fn().mockResolvedValue();
    const onPosition = vi.fn().mockResolvedValue();
    await render({ onCompleteBlock, onPosition });
    await act(async () => buttonByText("Siguiente").click());
    // El servidor recuerda el módulo siguiente en la misma llamada: no hay una segunda petición de posición.
    expect(onCompleteBlock).toHaveBeenCalledWith("b1", "b2");
    expect(onPosition).not.toHaveBeenCalled();
    expect(lessonText()).toBe("Segundo");
  });

  it("si el servidor no deja completar el módulo avisa y la persona se queda donde estaba", async () => {
    const onCompleteBlock = vi.fn().mockRejectedValue(new Error("Dedica un momento más a este módulo antes de continuar (unos 9 segundos)."));
    await render({ onCompleteBlock, onPosition: vi.fn() });
    await act(async () => buttonByText("Siguiente").click());
    expect(lessonText()).toBe("Primero");
    expect(document.body.textContent).toContain("Dedica un momento más");
    expect(buttonByText("Siguiente").disabled).toBe(false);
  });

  it("dos clics seguidos en siguiente piden completar el módulo una sola vez", async () => {
    let finish;
    const onCompleteBlock = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    await render({ onCompleteBlock, onPosition: vi.fn() });
    const next = buttonByText("Siguiente");
    await act(async () => {
      next.click();
      next.click();
    });
    expect(onCompleteBlock).toHaveBeenCalledTimes(1);
    await act(async () => finish());
  });

  it("un módulo que el servidor ya tenía completado no se vuelve a pedir, pero sí se recuerda la posición", async () => {
    const onCompleteBlock = vi.fn().mockResolvedValue();
    const onPosition = vi.fn().mockResolvedValue();
    await render({ onCompleteBlock, onPosition, learningProgress: { completed_block_ids: ["b1"], last_block_id: "b1" } });
    await act(async () => buttonByText("Siguiente").click());
    expect(onCompleteBlock).not.toHaveBeenCalled();
    expect(onPosition).toHaveBeenCalledWith("b2");
    expect(lessonText()).toBe("Segundo");
  });

  it("si falla guardar la posición no cambia de módulo y muestra el error", async () => {
    const onPosition = vi.fn().mockRejectedValue(new Error("sin red"));
    await render({ onCompleteBlock: vi.fn().mockResolvedValue(), onPosition, learningProgress: { completed_block_ids: ["b1"], last_block_id: "b2" } });
    await act(async () => buttonByText("Anterior").click());
    expect(onPosition).toHaveBeenCalledWith("b1");
    expect(lessonText()).toBe("Segundo");
    expect(document.body.textContent).toContain("sin red");
  });

  it("retoma en el último módulo guardado", async () => {
    await render({ onCompleteBlock: vi.fn(), learningProgress: { completed_block_ids: ["b1"], last_block_id: "b2" } });
    expect(lessonText()).toBe("Segundo");
    expect(document.body.querySelectorAll(".course-index__item")[2].disabled).toBe(true);
  });

  it("guarda la posición al volver a un módulo desbloqueado", async () => {
    const onPosition = vi.fn().mockResolvedValue({ progress: { completed_block_ids: ["b1"], last_block_id: "b1" } });
    await render({ onCompleteBlock: vi.fn(), onPosition, learningProgress: { completed_block_ids: ["b1"], last_block_id: "b2" } });
    await act(async () => document.body.querySelectorAll(".course-index__item")[0].click());
    expect(onPosition).toHaveBeenCalledWith("b1");
    expect(lessonText()).toBe("Primero");
  });

  it("un quiz sin aprobar bloquea siguiente y se pide al servidor calificarlo", async () => {
    const onSubmitQuiz = vi.fn().mockResolvedValue({ correct: 1, total: 1, percentage: 100, passed: true, results: [true] });
    await render({ onCompleteBlock: vi.fn().mockResolvedValue(), onPosition: vi.fn(), onSubmitQuiz, learningProgress: { completed_block_ids: ["b1", "b2"], last_block_id: "q1" } });
    expect(buttonByText("Completar curso").disabled).toBe(true);
    await act(async () => buttonByText("Comenzar").click());
    await act(async () => document.body.querySelectorAll(".quiz-option-card")[1].click());
    await act(async () => buttonByText("Finalizar").click());
    expect(onSubmitQuiz).toHaveBeenCalledWith("q1", [1]);
    expect(buttonByText("Completar curso").disabled).toBe(false);
  });
});
