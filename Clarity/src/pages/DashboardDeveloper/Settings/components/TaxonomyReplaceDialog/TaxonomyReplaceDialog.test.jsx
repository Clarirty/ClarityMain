import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TaxonomyReplaceDialog from "./TaxonomyReplaceDialog";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const USAGE = { courses: 2, skill_questions: 0, bank_questions: 0, banks: 0, exam_questions: 6, exams: 3, people: 2, needs: 4, open_needs: 1, job_titles: 1, contexts: 0 };
const plan = (overrides = {}) => ({
  mode: "replace",
  summary: { final: 3, kept: 1, created: 2, removed: 1, toDecide: 2 },
  created: [{ skill: "Hojas de cálculo", category: "Técnicas", subcategory: "Ofimática" }, { skill: "Comunicación asertiva", category: "Blandas", subcategory: "Equipos" }],
  kept: [{ id: "k1", skill: "Jira", previous: null, moved: false }],
  removed: [{ id: "r1", skill: "Trello" }],
  decisions: [
    { id: "d1", skill: "Excel Básico", category: "Técnicas", subcategory: "Ofimática", usage: USAGE, suggestion: null },
    { id: "d2", skill: "Comunicacion asertiva", category: "Blandas", subcategory: "Equipos", usage: { ...USAGE, courses: 0 }, suggestion: "Comunicación asertiva" },
  ],
  challengeConflicts: [],
  generationActive: false,
  canApply: true,
  ...overrides,
});

let root;
let container;
let onApply;
beforeEach(() => {
  onApply = vi.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const render = (props) => act(async () => root.render(<TaxonomyReplaceDialog isOpen fileName="final.xlsx" onClose={() => {}} onApply={onApply} {...props} />));
const footerButton = (text) => [...document.body.querySelectorAll(".modal-footer button")].find((button) => button.textContent.trim() === text);
async function choose(skill, optionText) {
  await act(async () => document.body.querySelector(`[aria-label="Qué pasa con ${skill}"]`).click());
  const option = [...document.body.querySelectorAll('[role="option"]')].find((node) => node.textContent.trim() === optionText);
  await act(async () => option.click());
}

// Reemplazar pide revisar y escribir REEMPLAZAR en una confirmación aparte.
async function reviewAndReplace() {
  await act(async () => footerButton("Revisar y reemplazar").click());
  const dialog = [...document.body.querySelectorAll('[role="dialog"]')].at(-1);
  const confirm = () => [...dialog.querySelectorAll("button")].find((button) => button.textContent.trim() === "Reemplazar taxonomía");
  expect(dialog.textContent).toContain("Nivel 3");
  expect(confirm().disabled).toBe(true);
  const input = dialog.querySelector("input");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "REEMPLAZAR");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => confirm().click());
}

describe("TaxonomyReplaceDialog", () => {
  it("con filas por corregir solo las muestra y no deja aplicar", async () => {
    await render({ problems: [{ row: 4, message: "Falta la categoría." }], plan: null });
    expect(document.body.textContent).toContain("El archivo tiene 1 fila por corregir");
    expect([...document.body.querySelectorAll("tbody tr td")].map((cell) => cell.textContent.trim())).toEqual(["4", "Error Falta la categoría."]);
    expect(footerButton("Revisar y reemplazar")).toBeUndefined();
  });

  it("muestra el plan con lo que usa cada habilidad que sale y propone solo el mismo nombre salvo tildes", async () => {
    await render({ plan: { data: plan() } });
    const text = document.body.textContent;
    expect(text).toContain("1 siguen y conservan todo lo suyo");
    expect(text).toContain("Se usa en: 2 cursos · 3 exámenes de 2 personas · 4 necesidades de contenido (1 abierta) · 1 cargo");
    expect(document.body.querySelector('[aria-label="Qué pasa con Comunicacion asertiva"]').textContent).toContain("Comunicación asertiva");
    expect(document.body.querySelector('[aria-label="Qué pasa con Excel Básico"]').textContent).toContain("Elegir…");
    expect(text).toContain("Falta decidir 1 habilidad.");
  });

  it("no deja aplicar hasta decidir cada habilidad; aplica con las decisiones (sin reemplazo = null)", async () => {
    await render({ plan: { data: plan() } });
    expect(footerButton("Revisar y reemplazar").disabled).toBe(true);
    await choose("Excel Básico", "Sin reemplazo (se quita lo suyo)");
    expect(document.body.textContent).toContain("1 habilidad sale sin reemplazo");
    expect(footerButton("Revisar y reemplazar").disabled).toBe(false);
    expect(onApply).not.toHaveBeenCalled();
    await reviewAndReplace();
    expect(onApply).toHaveBeenCalledWith({ d1: null, d2: "Comunicación asertiva" });

    await choose("Excel Básico", "Hojas de cálculo");
    await reviewAndReplace();
    expect(onApply).toHaveBeenLastCalledWith({ d1: "Hojas de cálculo", d2: "Comunicación asertiva" });
  });

  it("si falta la competencia de un desafío lo explica y no deja aplicar", async () => {
    await render({ plan: { data: plan({ decisions: [], canApply: false, challengeConflicts: [{ competency: "Jira", titles: ["El sprint del cierre"] }] }) } });
    expect(document.body.textContent).toContain("Faltan competencias que usan los desafíos");
    expect(document.body.textContent).toContain("Jira: El sprint del cierre");
    expect(footerButton("Revisar y reemplazar").disabled).toBe(true);
  });

  it("sin taxonomía es una carga", async () => {
    await render({ plan: { data: plan({ mode: "load", decisions: [], kept: [], removed: [], summary: { final: 2, kept: 0, created: 2, removed: 0, toDecide: 0 } }) } });
    expect(document.body.querySelector(".modal-title").textContent).toBe("Cargar taxonomía");
    expect(footerButton("Cargar taxonomía").disabled).toBe(false);
  });
});
