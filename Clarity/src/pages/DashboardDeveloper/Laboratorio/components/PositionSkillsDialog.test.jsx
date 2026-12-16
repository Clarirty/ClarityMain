import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ resolvePositionSkills: vi.fn() }));
vi.mock("../services/banksApi", () => api);

import PositionSkillsDialog from "./PositionSkillsDialog";
import BanksTab from "./BanksTab";
import { skillsSource } from "../utils/bankLabels";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

const skill = (id, name, category = "General") => ({ id, skill: name, categoryName: category });
const TAXONOMY = [
  { id: "s1", skill: "Excel Básico", category: "Herramientas" }, { id: "s2", skill: "Jira", category: "Herramientas" },
  { id: "s3", skill: "Contabilidad general", category: "Finanzas" }, { id: "s4", skill: "Análisis financiero", category: "Finanzas" },
];
const resolved = (extra = {}) => ({ isCached: false, approved_by: null, skills: [skill("s1", "Excel Básico"), skill("s2", "Jira")], ...extra });

const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); }); };
const click = async element => act(async () => element.click());
const button = (label, scope = document.body) => [...scope.querySelectorAll("button")].find(item => item.textContent.trim() === label);
const listed = () => [...document.body.querySelectorAll(".position-skills__list li strong")].map(item => item.textContent);

async function open(props = {}) {
  const onSave = vi.fn();
  const onClose = vi.fn();
  await act(async () => root.render(<PositionSkillsDialog positionName="Contador" hasBank={false} taxonomy={TAXONOMY} isSaving={false} onSave={onSave} onClose={onClose} {...props} />));
  await settle();
  return { onSave, onClose };
}

beforeEach(() => {
  api.resolvePositionSkills.mockReset().mockResolvedValue(resolved());
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("origen de las competencias", () => {
  it("distingue lo aprobado, lo guardado de un examen y lo que solo sugiere la IA", () => {
    expect(skillsSource({ isCached: true, approved_by: "u1" }).label).toBe("Aprobadas por Clarity");
    expect(skillsSource({ isCached: true, approved_by: null }).label).toBe("Guardadas de un examen anterior");
    expect(skillsSource({ isCached: false }).label).toBe("Sugeridas por IA, sin aprobar");
    expect(skillsSource(null)).toBeNull();
  });
});

describe("Competencias de un cargo", () => {
  it("pide las competencias del cargo, las lista y avisa que valen para todas las empresas", async () => {
    await open({ hasBank: true });
    expect(api.resolvePositionSkills).toHaveBeenCalledWith("Contador");
    expect(document.body.textContent).toContain("Competencias de «Contador»");
    expect(listed()).toEqual(["Excel Básico", "Jira"]);
    expect(document.body.textContent).toContain("Sugeridas por IA, sin aprobar");
    expect(document.body.textContent).toContain("todas las empresas");
    expect(document.body.textContent).toContain("usa «Regenerar»");
    expect(document.body.textContent).toContain("2 de 9 competencias");
  });

  it("si el cargo aún no tiene banco no habla de regenerar", async () => {
    await open({ hasBank: false });
    expect(document.body.textContent).not.toContain("Regenerar");
  });

  it("quitar una competencia la saca de la lista y guardar manda solo las que quedan", async () => {
    const { onSave } = await open();
    await click(document.body.querySelector('button[aria-label="Quitar Jira"]'));
    expect(listed()).toEqual(["Excel Básico"]);
    await click(button("Guardar competencias"));
    expect(onSave).toHaveBeenCalledWith(["s1"]);
  });

  it("agregar desde la taxonomía suma la competencia; las que ya están no se ofrecen", async () => {
    const { onSave } = await open();
    await click(document.body.querySelector(".select-control"));
    const labels = [...document.body.querySelectorAll('[role="option"]')].map(option => option.textContent);
    expect(labels).toEqual(["[Finanzas] Contabilidad general", "[Finanzas] Análisis financiero"]);
    // Las opciones del Select se eligen con clic (el mousedown solo evita que el control pierda el foco).
    await act(async () => { [...document.body.querySelectorAll('[role="option"]')][0].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
    await click(button("Agregar"));
    expect(listed()).toEqual(["Excel Básico", "Jira", "Contabilidad general"]);
    await click(button("Guardar competencias"));
    expect(onSave).toHaveBeenCalledWith(["s1", "s2", "s3"]);
  });

  it("sin competencias no se puede guardar", async () => {
    await open();
    await click(document.body.querySelector('button[aria-label="Quitar Excel Básico"]'));
    await click(document.body.querySelector('button[aria-label="Quitar Jira"]'));
    expect(document.body.textContent).toContain("Agrega al menos una competencia");
    expect(button("Guardar competencias").disabled).toBe(true);
  });

  it("con 9 competencias ya no se ofrece agregar más", async () => {
    const nine = Array.from({ length: 9 }, (_, index) => skill(`k${index}`, `Competencia ${index}`));
    api.resolvePositionSkills.mockResolvedValue(resolved({ skills: nine }));
    await open();
    expect(document.body.textContent).toContain("9 de 9 competencias");
    expect(button("Agregar")).toBeUndefined();
    expect(document.body.textContent).toContain("es el máximo de un examen");
  });

  it("un error al cargar se muestra y no deja guardar", async () => {
    api.resolvePositionSkills.mockRejectedValue(new Error("Gemini no respondió."));
    await open();
    expect(document.body.textContent).toContain("Gemini no respondió.");
    expect(button("Guardar competencias").disabled).toBe(true);
  });

  it("cancelar cierra sin guardar", async () => {
    const { onSave, onClose } = await open();
    await click(button("Cancelar"));
    expect(onClose).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("Por cargo: Competencias en el menú de la fila", () => {
  const banks = overrides => ({
    companyId: "c1", setCompanyId: vi.fn(), error: null, isLoading: false, detailId: null, openDetail: vi.fn(), closeDetail: vi.fn(), detail: null, detailError: null, isLoadingDetail: false,
    busy: false, isBusy: () => false, reload: vi.fn(), generate: vi.fn(), generatePending: vi.fn(), retire: vi.fn(), regenerate: vi.fn(), flag: vi.fn(), setAutoPublish: vi.fn(),
    saveSkills: vi.fn(async () => true), queue: { jobs: [] },
    overview: {
      company: { id: "c1", name: "Andina" }, context: { used: true, source: "profile" }, autoPublish: { enabled: true }, quota: { pausedUntil: null }, queue: { pending: 0, failed: 0 },
      positions: [{ positionKey: "contador", name: "Contador", people: 4, state: "ready", bank: { id: "b1", status: "ready", usesContext: true, variants: { expected: 2, ready: 2 } } }],
    },
    ...overrides,
  });

  it("cada cargo lo tiene en su menú; guardar manda el nombre del cargo y las competencias, y cierra el diálogo", async () => {
    const props = banks();
    await act(async () => root.render(<BanksTab banks={props} companies={[{ id: "c1", name: "Andina" }]} taxonomy={TAXONOMY} />));
    await click(container.querySelector("tbody tr .action-menu-trigger"));
    await click([...document.body.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.trim() === "Competencias"));
    await settle();
    expect(document.body.textContent).toContain("Competencias de «Contador»");
    expect(document.body.textContent).toContain("usa «Regenerar»");

    await click(document.body.querySelector('button[aria-label="Quitar Jira"]'));
    await click(button("Guardar competencias"));
    expect(props.saveSkills).toHaveBeenCalledWith("Contador", ["s1"]);
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });
});
