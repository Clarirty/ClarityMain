import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import BanksTab from "./BanksTab";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

// Una planta mínima: estas pruebas son del panel de detalle de un banco, que se abre desde la fila.
const makeBanks = (overrides = {}) => ({
  companyId: "c1", setCompanyId: vi.fn(), error: null, isLoading: false, queue: { jobs: [] },
  overview: { company: { id: "c1", name: "Andina" }, context: { used: true, reason: null, source: "profile" }, autoPublish: { enabled: true }, quota: { pausedUntil: null }, queue: { pending: 0, failed: 0 }, positions: [] },
  detailId: null, openDetail: vi.fn(), closeDetail: vi.fn(), detail: null, detailError: null, isLoadingDetail: false,
  busy: false, isBusy: () => false, reload: vi.fn(),
  generate: vi.fn(), generatePending: vi.fn(), retire: vi.fn(), regenerate: vi.fn(), flag: vi.fn(async () => true), saveSkills: vi.fn(), setAutoPublish: vi.fn(),
  ...overrides,
});

const render = async (banks) => act(async () => root.render(<BanksTab banks={banks} companies={[{ id: "c1", name: "Andina" }]} />));
const button = (label, scope = document.body) => [...scope.querySelectorAll("button")].find((item) => item.textContent.trim() === label);
const click = async (element) => act(async () => element.click());

const typeInto = async (element, text) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
  await act(async () => {
    setter.call(element, text);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("Por cargo: detalle del banco", () => {
  const question = (id, extra = {}) => ({
    id, skillId: "s1", skillName: "Orden operativo", text: `Escenario de la pregunta ${id}. ¿Qué haces primero?`, options: ["A uno", "B dos", "C tres", "D cuatro"], correctIndex: 1,
    rationale: "Prioriza lo urgente", facet: "Priorización", difficulty: "basica", flagged: false, flagReason: null, ...extra,
  });
  const detail = {
    id: "b-ready", kind: "company", status: "ready", positionName: "Vendedor", skills: [{ id: "s1", name: "Orden operativo" }, { id: "s2", name: "Trabajo en equipo" }],
    origin: { requestedVia: "bulk_button", createdAt: "2026-06-01T12:00:00Z", createdBy: "Laura", readyAt: "2026-06-01T12:05:00Z", retiredAt: null },
    context: { hash: "abcdef1234567890", source: "profile", createdAt: "2026-06-01T12:00:00Z", brief: { actividad: "Distribución", brechas: ["Errores de inventario"], herramientas: ["SAP", "Zoho"] } },
    variants: [
      { id: "v1", variantNo: 1, status: "ready", questions: [question("q1"), question("q2", { flagged: true, flagReason: "Ambigua" }), question("q3", { skillId: "s2", skillName: "Trabajo en equipo", difficulty: "avanzada" })] },
      { id: "v2", variantNo: 2, status: "ready", questions: [question("q4", { text: "Otra variante distinta. ¿Qué haces?" })] },
    ],
    jobs: [{ id: "j1", variantNo: 1, status: "succeeded", attempts: 1, maxAttempts: 5, errorCode: null }],
    runs: [{ id: "r1", at: "2026-06-01T12:01:00Z", outcome: "ok", model: "gemini-lite", accepted: 2, requested: 2, durationMs: 4200, promptVersion: "exam-v3" }, { id: "r2", at: "2026-06-01T12:02:00Z", outcome: "ok", model: "gemini-lite", accepted: 2, requested: 2, durationMs: 1500, promptVersion: "verify-v1" }],
    events: [
      { id: 2, at: "2026-06-01T12:05:00Z", action: "bank_ready", details: {}, actorType: "system" },
      { id: 1, at: "2026-06-01T12:00:00Z", action: "bank_generation_requested", details: { variants: 2 }, actorName: "Laura", actorType: "developer" },
    ],
  };
  const panel = () => document.body.querySelector('[role="dialog"]');
  const tab = (label) => [...panel().querySelectorAll('[role="tab"]')].find((item) => item.textContent.trim().startsWith(label));
  const open = async (props = {}) => { const banks = makeBanks({ detailId: "b-ready", detail, ...props }); await render(banks); return banks; };

  it("abre en Resumen: origen, competencias como etiquetas y el contexto de la empresa usado", async () => {
    await open();
    const text = panel().textContent;
    expect(text).toContain("Vendedor");
    expect(text).toContain("Banco de preguntas");
    expect(text).toContain("Laura");
    expect(text).toContain("Botón «Generar exámenes base»");
    expect(text).toContain("Con contexto de la empresa");
    expect([...panel().querySelectorAll(".bank-tags .tag")].map((item) => item.textContent)).toEqual(expect.arrayContaining(["Orden operativo", "Trabajo en equipo", "SAP", "Zoho"]));
    expect(text).toContain("abcdef12");
    expect(text).toContain("Errores de inventario");
  });

  it("las pestañas llevan contadores y el panel dice cuántas preguntas están marcadas", async () => {
    await open();
    expect(panel().textContent).toContain("1 pregunta marcada");
    expect(tab("Preguntas").textContent).toContain("4");
    expect(tab("Generación").textContent).toContain("2");
    expect(tab("Historial").textContent).toContain("2");
  });

  it("Preguntas: solo la primera competencia está abierta; cada pregunta muestra dificultad, opciones con letra y la correcta", async () => {
    await open();
    await click(tab("Preguntas"));
    expect(panel().textContent).toContain("Orden operativo");
    expect(panel().textContent).toContain("Trabajo en equipo");
    expect(panel().textContent).toContain("Escenario de la pregunta q1");
    expect(panel().textContent).not.toContain("Escenario de la pregunta q3"); // su competencia está cerrada
    const correct = panel().querySelector(".question-card__options .is-correct");
    expect(correct.textContent).toContain("B");
    expect(correct.textContent).toContain("Correcta");
    expect(panel().textContent).toContain("Básica");
    expect(panel().textContent).toContain("Marcada");
    expect(panel().textContent).toContain("Motivo: Ambigua");
  });

  it("Preguntas: expandir todo, contraer todo y cambiar de variante", async () => {
    await open();
    await click(tab("Preguntas"));
    await click(button("Expandir todo", panel()));
    expect(panel().textContent).toContain("Escenario de la pregunta q3");
    await click(button("Contraer todo", panel()));
    expect(panel().textContent).not.toContain("Escenario de la pregunta q1");

    await click([...panel().querySelectorAll('[role="tab"]')].find((item) => item.textContent.startsWith("Variante 2")));
    expect(panel().textContent).toContain("Otra variante distinta");
    expect(panel().textContent).not.toContain("Escenario de la pregunta q1");
  });

  it("Preguntas: «solo marcadas» deja solo las marcadas abiertas; el filtro se apaga al cambiar de variante y no se ofrece si no hay marcadas", async () => {
    await open();
    await click(tab("Preguntas"));
    const filter = () => [...panel().querySelectorAll("button")].find((item) => item.textContent.includes("Solo marcadas"));
    await click(filter());
    expect(panel().textContent).toContain("Escenario de la pregunta q2");
    expect(panel().textContent).not.toContain("Escenario de la pregunta q1");
    expect(panel().textContent).not.toContain("Escenario de la pregunta q3");
    expect(filter().getAttribute("aria-pressed")).toBe("true");

    await click([...panel().querySelectorAll('[role="tab"]')].find((item) => item.textContent.startsWith("Variante 2")));
    expect(panel().textContent).toContain("Otra variante distinta");
    expect(filter().getAttribute("aria-pressed")).toBe("false");
    expect(filter().disabled).toBe(true); // la variante 2 no tiene preguntas marcadas
  });

  it("marcar una pregunta abre el motivo y manda su id; una ya marcada no ofrece el botón", async () => {
    const banks = await open();
    await click(tab("Preguntas"));
    const marks = [...panel().querySelectorAll("button")].filter((item) => item.textContent.includes("Marcar para revisión"));
    expect(marks).toHaveLength(1); // q2 ya está marcada; q3 está en una competencia cerrada
    await click(marks[0]);
    const dialogs = document.body.querySelectorAll('[role="dialog"]');
    const reasonDialog = dialogs[dialogs.length - 1];
    await typeInto(reasonDialog.querySelector("textarea"), "El escenario es ambiguo");
    await click(button("Marcar", reasonDialog));
    expect(banks.flag).toHaveBeenCalledWith("q1", "El escenario es ambiguo");
  });

  it("la explicación de la respuesta se despliega a pedido", async () => {
    await open();
    await click(tab("Preguntas"));
    expect(panel().textContent).not.toContain("Prioriza lo urgente");
    await click([...panel().querySelectorAll("button")].find((item) => item.textContent.includes("Por qué es la correcta")));
    expect(panel().textContent).toContain("Prioriza lo urgente");
  });

  it("Generación distingue la generación de la revisión y Historial va del más antiguo al más reciente", async () => {
    await open();
    await click(tab("Generación"));
    expect(panel().textContent).toContain("Generación");
    expect(panel().textContent).toContain("Revisión");
    expect(panel().textContent).toContain("gemini-lite");
    expect(panel().textContent).toContain("4.2 s");

    await click(tab("Historial"));
    const items = [...panel().querySelectorAll(".bank-history__item")].map((item) => item.textContent);
    expect(items[0]).toContain("Se pidió generar el banco con 2 variantes");
    expect(items[0]).toContain("Laura");
    expect(items[1]).toContain("El banco quedó listo");
    expect(items[1]).toContain("Sistema");
  });

  it("un banco sin contexto explica que se generó solo con el cargo, y un error se muestra", async () => {
    await open({ detail: { ...detail, context: null } });
    expect(panel().textContent).toContain("Solo con el cargo");
    expect(panel().textContent).toContain("la empresa no tenía contexto suficiente");
    await render(makeBanks({ detailId: "b1", detail: null, detailError: "No encontramos ese banco." }));
    expect(panel().textContent).toContain("No encontramos ese banco.");
  });
});

describe("Por cargo: exámenes reales entregados", () => {
  const panel = () => document.body.querySelector('[role="dialog"]');
  const tab = (label) => [...panel().querySelectorAll('[role="tab"]')].find((item) => item.textContent.trim().startsWith(label));
  const base = {
    id: "b1", status: "ready", positionName: "Vendedor", skills: [], origin: { requestedVia: "bulk_button", createdAt: "2026-06-01T12:00:00Z", readyAt: null, retiredAt: null }, context: null,
    variants: [], jobs: [], runs: [], events: [],
  };

  it("Entregados lista a quién se le entregó, de qué variante, si lo abrió y su resultado; sin entregas lo dice", async () => {
    const assignments = [
      { examId: "e1", personName: "Ana Pérez", variantNo: 1, status: "completed", assignedAt: "2026-06-02T10:00:00Z", firstOpenedAt: "2026-06-02T11:00:00Z", completedAt: "2026-06-02T11:30:00Z", percentage: 80 },
      { examId: "e2", personName: "Luis Gómez", variantNo: 2, status: "delivered", assignedAt: "2026-06-03T10:00:00Z", firstOpenedAt: null, completedAt: null, percentage: null },
    ];
    await render(makeBanks({ detailId: "b1", detail: { ...base, assignments } }));
    expect(tab("Entregados").textContent).toContain("2");
    await click(tab("Entregados"));
    const rows = [...panel().querySelectorAll("tbody tr")].map((row) => row.textContent);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Ana Pérez");
    expect(rows[0]).toContain("Variante 1");
    expect(rows[0]).toContain("Respondido");
    expect(rows[0]).toContain("80 %");
    expect(rows[1]).toContain("Sin abrir");

    await render(makeBanks({ detailId: "b1", detail: { ...base, assignments: [] } }));
    await click(tab("Entregados"));
    expect(panel().textContent).toContain("Aún no se ha entregado ningún examen de este banco.");
  });

  it("la fila de cada cargo dice cuántos exámenes se entregaron y cuántas personas esperan", async () => {
    const positions = [{ positionKey: "vendedor", name: "Vendedor", people: 3, state: "ready", bank: { id: "b1", status: "ready", usesContext: true, variants: { expected: 2, ready: 2 } }, delivered: 2, waiting: 1 }];
    await render(makeBanks({ overview: { company: { id: "c1", name: "Andina" }, context: { used: true, reason: null, source: "profile" }, autoPublish: { enabled: true }, quota: { pausedUntil: null }, queue: { pending: 0, failed: 0 }, positions } }));
    expect(document.body.textContent).toContain("2 exámenes entregados · 1 esperando");
    expect(document.body.querySelector("tbody td.col-num").textContent).toBe("3");
  });
});
