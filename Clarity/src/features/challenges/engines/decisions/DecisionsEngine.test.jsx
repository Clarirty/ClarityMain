import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DecisionsMain } from "./DecisionsEngine";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const sheet = (c2 = "", d2 = "") => ({
  kind: "sheet", file: "Facturas.xlsx", header: ["Proveedor", "Subtotal", "IVA", "Total"],
  rows: [[{ value: "Papelería", formula: null }, { value: "1.200.000", formula: null }, { value: c2, formula: c2 ? "=B2*19%" : null }, { value: d2, formula: null }]],
});
const step = (index, title) => ({
  step: index, title, prompt: `Pregunta ${index + 1}`, marks: [index === 0 ? "C2" : "D2"],
  options: [{ id: "a", text: `Opción A${index}` }, { id: "b", text: `Opción B${index}` }],
});
const first = { workspace: sheet(), corrected_workspace: null, note: null, steps_total: 2, best_count: 0, answered: [], current: step(0, "El IVA"), result: null };
const wrong = {
  ...first,
  workspace: sheet("22.800.000"), corrected_workspace: sheet("228.000"),
  answered: [{ step: 0, title: "El IVA", prompt: "Pregunta 1", choice: "Opción A0", grade: "bad", tone: "err", label: "Por mejorar", feedback: "Multiplicaste por 19.", best: "Opción B0", marks: ["C2"] }],
  current: step(1, "El total"),
};
const finished = {
  ...wrong, workspace: sheet("228.000", "1.428.000"), corrected_workspace: null, best_count: 1,
  answered: [...wrong.answered, { step: 1, title: "El total", prompt: "Pregunta 2", choice: "Opción B1", grade: "best", tone: "ok", label: "La mejor decisión", feedback: "Correcto.", best: null, marks: ["D2"] }],
  current: null,
  result: { score: 50, outcome: { label: "Vas bien", text: "Repasa." }, tally: [{ grade: "best", label: "La mejor decisión", tone: "ok", count: 1 }, { grade: "ok", label: "Aceptable", tone: "warn", count: 0 }, { grade: "bad", label: "Por mejorar", tone: "err", count: 1 }] },
};

let root;
let container;
const text = () => container.textContent;
const render = async (view, props = {}) => {
  await act(async () => {
    root.render(<DecisionsMain view={view} busy={false} onAnswer={() => {}} onRestart={() => {}} onExit={() => {}} {...props} />);
  });
};
const flush = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); }); };
const button = (label) => [...container.querySelectorAll("button")].find((item) => item.textContent.includes(label));

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("DecisionsMain", () => {
  it("muestra la hoja con la celda del paso señalada y las opciones", async () => {
    await render(first);
    expect(text()).toContain("Facturas.xlsx");
    expect(container.querySelector(".sheet__cell--mark")).not.toBeNull();
    expect(text()).toContain("Opción A0");
    expect(text()).toContain("Paso 1 de 2");
  });

  it("eliges → revisando → comentario con la mejor opción → Continuar lleva al siguiente paso con la hoja corregida", async () => {
    const onAnswer = vi.fn();
    await render(first, { onAnswer });
    await act(async () => { button("Opción A0").click(); });
    expect(onAnswer).toHaveBeenCalledWith({ step: 0, option: "a" });
    expect(text()).toContain("Revisando tu decisión");

    await render(wrong, { onAnswer });
    await flush();
    expect(text()).toContain("Por mejorar");
    expect(text()).toContain("La mejor opción:");
    expect(text()).toContain("Opción B0");
    expect(text()).toContain("22.800.000"); // el efecto de lo que eligió
    expect(text()).not.toContain("Opción A1"); // el siguiente paso espera a "Continuar"

    await act(async () => { button("Continuar").click(); });
    expect(text()).toContain("El total");
    expect(text()).toContain("Opción A1");
    expect(text()).toContain("228.000"); // corregida para seguir
    expect(text()).not.toContain("22.800.000");
  });

  it("al último paso: comentario, luego el resultado; avisa que terminó una sola vez", async () => {
    const onFinished = vi.fn();
    await render(wrong, { onFinished });
    await render(finished, { onFinished });
    await flush();
    expect(text()).toContain("La mejor decisión");
    expect(button("Ver resultado")).toBeTruthy();
    expect(onFinished).not.toHaveBeenCalled();

    await act(async () => { button("Ver resultado").click(); });
    expect(text()).toContain("Vas bien");
    expect(text()).toContain("50");
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it("si la respuesta no se guarda, la opción vuelve a quedar libre", async () => {
    await render(first, { busy: false });
    await act(async () => { button("Opción B0").click(); });
    await render(first, { busy: true });
    await render(first, { busy: false });
    expect(text()).not.toContain("Revisando tu decisión");
    expect(button("Opción B0").disabled).toBe(false);
  });

  it("el número 2 elige la segunda opción", async () => {
    const onAnswer = vi.fn();
    await render(first, { onAnswer });
    await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "2" })); });
    expect(onAnswer).toHaveBeenCalledWith({ step: 0, option: "b" });
  });
});
