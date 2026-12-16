import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import QuizBlockEditor from "./QuizBlockEditor";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const quiz = (questions) => ({ id: "q1", type: "quiz", data: { questions } });
const question = (text, options, correctIndex = 0) => ({ question: text, options, correctIndex });

let root;
let container;
let onUpdate;

async function show(block) {
  await act(async () => {
    root.render(<QuizBlockEditor block={block} onUpdate={onUpdate} />);
  });
}

const click = (node) => act(async () => node.click());
const buttonByText = (text) => [...container.querySelectorAll("button")].find((button) => button.textContent.trim() === text);
// El diálogo de confirmación se abre en document.body (portal).
const dialogButton = (text) => [...document.body.querySelectorAll(".modal-footer button")].find((button) => button.textContent.trim() === text);
const setValue = (field, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });

// Lo que recibió onUpdate en la última llamada: [id de la pieza, cambios]
const lastUpdate = () => onUpdate.mock.calls.at(-1);

beforeEach(() => {
  onUpdate = vi.fn();
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
});

describe("QuizBlockEditor", () => {
  it("muestra cada pregunta con sus opciones y marca la correcta", async () => {
    await show(quiz([question("¿Capital de Francia?", ["Roma", "París"], 1)]));
    expect(container.querySelector(".quiz-question-input").value).toBe("¿Capital de Francia?");
    const options = [...container.querySelectorAll(".quiz-option-input")].map((field) => field.value);
    expect(options).toEqual(["Roma", "París"]);
    const radios = [...container.querySelectorAll('input[type="radio"]')];
    expect(radios.map((radio) => radio.checked)).toEqual([false, true]);
  });

  it("cambiar el texto de una pregunta avisa con la pregunta actualizada y el resto intacto", async () => {
    await show(quiz([question("Primera", ["a", "b"]), question("Segunda", ["c", "d"])]));
    await setValue(container.querySelectorAll(".quiz-question-input")[1], "Segunda editada");
    const [id, change] = lastUpdate();
    expect(id).toBe("q1");
    expect(change.data.questions.map((q) => q.question)).toEqual(["Primera", "Segunda editada"]);
  });

  it("elegir otra respuesta correcta actualiza solo ese índice", async () => {
    await show(quiz([question("Pregunta", ["a", "b", "c"], 0)]));
    await click(container.querySelectorAll('input[type="radio"]')[2]);
    expect(lastUpdate()[1].data.questions[0].correctIndex).toBe(2);
  });

  it("añadir opción agrega una vacía al final", async () => {
    await show(quiz([question("Pregunta", ["a", "b"])]));
    await click(buttonByText("+ Añadir opción"));
    expect(lastUpdate()[1].data.questions[0].options).toEqual(["a", "b", ""]);
  });

  it("no se puede quitar una opción cuando solo quedan dos", async () => {
    await show(quiz([question("Pregunta", ["a", "b"])]));
    expect(container.querySelector('[title="Eliminar opción"]')).toBeNull();
  });

  it("quitar la opción correcta pide confirmación y devuelve la correcta a la primera", async () => {
    await show(quiz([question("Pregunta", ["a", "b", "c"], 2)]));
    await click(container.querySelectorAll('[title="Eliminar opción"]')[2]);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Era la respuesta correcta");
    await click(dialogButton("Eliminar opción"));
    const updated = lastUpdate()[1].data.questions[0];
    expect(updated.options).toEqual(["a", "b"]);
    expect(updated.correctIndex).toBe(0);
  });

  it("quitar una opción anterior a la correcta mantiene marcada la misma respuesta", async () => {
    await show(quiz([question("Pregunta", ["a", "b", "c"], 2)]));
    await click(container.querySelectorAll('[title="Eliminar opción"]')[0]);
    await click(dialogButton("Eliminar opción"));
    const updated = lastUpdate()[1].data.questions[0];
    expect(updated.options).toEqual(["b", "c"]);
    expect(updated.options[updated.correctIndex]).toBe("c");
  });

  it("una opción vacía se quita sin preguntar", async () => {
    await show(quiz([question("Pregunta", ["a", "b", ""], 0)]));
    await click(container.querySelectorAll('[title="Eliminar opción"]')[2]);
    expect(lastUpdate()[1].data.questions[0].options).toEqual(["a", "b"]);
  });

  it("añadir pregunta agrega una con cuatro opciones vacías", async () => {
    await show(quiz([question("Pregunta", ["a", "b"])]));
    await click(buttonByText("+ Añadir pregunta"));
    const questions = lastUpdate()[1].data.questions;
    expect(questions).toHaveLength(2);
    expect(questions[1]).toEqual({ question: "", options: ["", "", "", ""], correctIndex: 0 });
  });

  it("borrar una pregunta pide confirmación y luego la quita de la lista", async () => {
    await show(quiz([question("Primera", ["a", "b"]), question("Segunda", ["c", "d"])]));
    await click(container.querySelectorAll(".quiz-question-card__header .piece-btn--delete")[0]);
    expect(onUpdate).not.toHaveBeenCalled();
    await click(dialogButton("Eliminar pregunta"));
    expect(lastUpdate()[1].data.questions.map((q) => q.question)).toEqual(["Segunda"]);
  });

  it("cancelar el borrado de una pregunta no cambia nada", async () => {
    await show(quiz([question("Primera", ["a", "b"])]));
    await click(container.querySelectorAll(".quiz-question-card__header .piece-btn--delete")[0]);
    await click(dialogButton("Cancelar"));
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
