import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import BanksTab from "./BanksTab";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

const bank = (overrides = {}) => ({ id: "b1", status: "ready", usesContext: true, variants: { expected: 2, ready: 2 }, ...overrides });
const position = (positionKey, name, state, extra = {}) => ({ positionKey, name, people: 3, state, bank: null, genericBank: null, ...extra });

const overviewWith = (positions, extra = {}) => ({
  company: { id: "c1", name: "Andina" }, context: { used: true, reason: null, source: "profile" },
  autoPublish: { enabled: true, pausedAt: null, pausedReason: null, pausedBy: null }, quota: { pausedUntil: null }, queue: { pending: 0, failed: 0 },
  positions, ...extra,
});

const POSITIONS = [
  position("contador", "Contador", "none"),
  position("vendedor", "Vendedor", "ready", { bank: bank({ id: "b-ready" }) }),
  position("operario", "Operario", "failed", { bank: bank({ id: "b-failed", status: "failed", variants: { expected: 2, ready: 0 } }) }),
  position("bodega", "Auxiliar de bodega", "generating", { bank: bank({ id: "b-gen", status: "generating", variants: { expected: 2, ready: 1 } }) }),
];

const makeBanks = (overrides = {}) => ({
  companyId: "c1", setCompanyId: vi.fn(), overview: overviewWith(POSITIONS), queue: { quota: { pausedUntil: null }, counts: {}, jobs: [] }, error: null, isLoading: false,
  detailId: null, openDetail: vi.fn(), closeDetail: vi.fn(), detail: null, detailError: null, isLoadingDetail: false,
  busy: false, isBusy: () => false, reload: vi.fn(),
  generate: vi.fn(async () => true), generatePending: vi.fn(async () => true), retire: vi.fn(async () => true), regenerate: vi.fn(async () => true),
  flag: vi.fn(async () => true), saveSkills: vi.fn(async () => true), setAutoPublish: vi.fn(async () => true),
  ...overrides,
});

const companies = [{ id: "c1", name: "Andina" }, { id: "c2", name: "Textiles" }];
const render = async (banks) => act(async () => root.render(<BanksTab banks={banks} companies={companies} />));
const button = (label, scope = document.body) => [...scope.querySelectorAll("button")].find((item) => item.textContent.trim() === label);
const rowOf = (name) => [...container.querySelectorAll("tbody tr")].find((row) => row.textContent.includes(name));
const click = async (element) => act(async () => element.click());
const menuItems = () => [...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent.trim());
const menuItem = (label) => [...document.body.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.trim() === label);
// Un menú abierto se cierra con Escape, como lo haría quien usa el teclado (element.click() no simula el clic «fuera»).
const closeMenu = async () => act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
const openMenu = async (name) => { await closeMenu(); await click(rowOf(name).querySelector(".action-menu-trigger")); };
const primaryOf = (name) => rowOf(name).querySelector(".banks-row-actions > button")?.textContent.trim();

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

describe("Por cargo: la planta", () => {
  it("sin empresa elegida solo invita a elegirla", async () => {
    await render(makeBanks({ companyId: "", overview: null }));
    expect(container.textContent).toContain("Elige una empresa");
    expect(container.querySelector("table")).toBeNull();
  });

  it("cada cargo muestra su estado y sus variantes, con UNA acción principal según su estado", async () => {
    await render(makeBanks());
    expect(rowOf("Contador").textContent).toContain("Sin banco");
    expect(rowOf("Vendedor").textContent).toContain("2/2 variantes");
    expect(rowOf("Operario").textContent).toContain("Falló");
    expect(rowOf("Auxiliar de bodega").textContent).toContain("1/2 variantes");
    expect(rowOf("Vendedor").querySelector("td.col-num").textContent).toBe("3");

    expect([primaryOf("Contador"), primaryOf("Vendedor"), primaryOf("Operario"), primaryOf("Auxiliar de bodega")]).toEqual(["Generar", undefined, "Reintentar", undefined]);
  });

  it("lo demás va en el menú de la fila, según el estado del banco", async () => {
    await render(makeBanks());
    await openMenu("Contador");
    expect(menuItems()).toEqual(["Competencias"]);
    await openMenu("Vendedor");
    expect(menuItems()).toEqual(["Ver banco", "Competencias", "Regenerar banco", "Retirar banco"]);
    await openMenu("Operario");
    expect(menuItems()).toEqual(["Ver banco", "Competencias"]);
    await openMenu("Auxiliar de bodega");
    expect(menuItems()).toEqual(["Ver banco", "Competencias"]);
  });

  it("el botón principal cuenta los pendientes y los pide todos de una vez", async () => {
    const banks = makeBanks();
    await render(banks);
    const generate = button("Generar exámenes base (2)"); // sin banco + fallido
    expect(generate).toBeDefined();
    await click(generate);
    expect(banks.generatePending).toHaveBeenCalledTimes(1);
  });

  it("sin nada pendiente no hay botón: se informa que todo está generado, o que se está generando", async () => {
    await render(makeBanks({ overview: overviewWith([POSITIONS[1]]) }));
    expect(container.textContent).toContain("Todos los cargos tienen su examen base");
    expect(container.querySelector(".banks-toolbar button[class*=primary]")).toBeNull();
    await render(makeBanks({ overview: overviewWith([POSITIONS[1]], { queue: { pending: 2, failed: 0 } }) }));
    expect(container.querySelector(".banks-status").textContent).toContain("Generando…");
  });

  it("Generar pide solo ese cargo, Reintentar vuelve a pedir el banco que falló sin pedir motivo y el nombre del cargo abre el banco", async () => {
    const banks = makeBanks();
    await render(banks);
    await click(button("Generar", rowOf("Contador")));
    expect(banks.generate).toHaveBeenCalledWith(["contador"]);
    await click(button("Reintentar", rowOf("Operario")));
    expect(banks.regenerate).toHaveBeenCalledWith("b-failed");
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    await click(button("Vendedor", rowOf("Vendedor")));
    expect(banks.openDetail).toHaveBeenCalledWith("b-ready");
    await openMenu("Operario");
    await click(menuItem("Ver banco"));
    expect(banks.openDetail).toHaveBeenCalledWith("b-failed");
  });

  it("las tarjetas resumen dicen el contexto, la cola y la publicación; la pausa de Gemini se avisa aparte", async () => {
    await render(makeBanks({ overview: overviewWith(POSITIONS, { quota: { pausedUntil: "2026-06-01T20:42:00Z" }, context: { used: false, reason: "no_context", source: "none" }, queue: { pending: 0, failed: 1 } }) }));
    expect(container.textContent).toContain("Gemini alcanzó su límite de uso");
    const cards = container.querySelector(".banks-summary").textContent;
    expect(cards).toContain("Sin contexto suficiente");
    expect(cards).toContain("La empresa aún no respondió su cuestionario");
    expect(cards).toContain("solo con el cargo");
    expect(cards).toContain("1 trabajo falló");
    expect(cards).toContain("Activa");
  });

  it("la cola muestra lo pendiente y lo fallido con su motivo, y esconde lo ya terminado", async () => {
    const jobs = [
      { id: "j1", positionName: "Contador", variantNo: 1, status: "waiting_quota", attempts: 0, maxAttempts: 5, nextAttemptAt: "2026-06-01T20:42:00Z", errorCode: null },
      { id: "j2", positionName: "Operario", variantNo: 2, status: "failed", attempts: 5, maxAttempts: 5, nextAttemptAt: null, errorCode: "max_attempts" },
      { id: "j3", positionName: "Vendedor", variantNo: 1, status: "succeeded", attempts: 1, maxAttempts: 5, nextAttemptAt: null, errorCode: null },
    ];
    await render(makeBanks({ queue: { quota: { pausedUntil: null }, counts: {}, jobs } }));
    const queue = container.querySelector(".banks-queue");
    expect(queue.textContent).toContain("Esperando cuota");
    expect(queue.textContent).toContain("Se agotaron los intentos");
    expect(queue.textContent).not.toContain("Vendedor");
  });
});

describe("Por cargo: acciones con motivo", () => {
  const openRetire = async (banks) => {
    await render(banks);
    await openMenu("Vendedor");
    await click(menuItem("Retirar banco"));
    return document.body.querySelector('[role="dialog"]');
  };

  it("retirar exige un motivo con el largo válido y manda el id del banco", async () => {
    const banks = makeBanks();
    const dialog = await openRetire(banks);
    expect(dialog.textContent).toContain("Vendedor");
    const confirm = () => button("Retirar banco", dialog);
    expect(confirm().disabled).toBe(true);

    await typeInto(dialog.querySelector("textarea"), "ab");
    expect(confirm().disabled).toBe(true);
    await typeInto(dialog.querySelector("textarea"), "  Cargo mal escrito  ");
    expect(confirm().disabled).toBe(false);

    await click(confirm());
    expect(banks.retire).toHaveBeenCalledWith("b-ready", "Cargo mal escrito");
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it("si el servidor rechaza la acción, el diálogo sigue abierto para corregir", async () => {
    const banks = makeBanks({ retire: vi.fn(async () => false) });
    const dialog = await openRetire(banks);
    await typeInto(dialog.querySelector("textarea"), "Motivo válido");
    await click(button("Retirar banco", dialog));
    expect(banks.retire).toHaveBeenCalledTimes(1);
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it("cancelar no hace nada", async () => {
    const banks = makeBanks();
    const dialog = await openRetire(banks);
    await click(button("Cancelar", dialog));
    expect(banks.retire).not.toHaveBeenCalled();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it("regenerar pide motivo y manda el id del banco", async () => {
    const banks = makeBanks();
    await render(banks);
    await openMenu("Vendedor");
    await click(menuItem("Regenerar banco"));
    const dialog = document.body.querySelector('[role="dialog"]');
    await typeInto(dialog.querySelector("textarea"), "Preguntas muy generales");
    await click(button("Regenerar", dialog));
    expect(banks.regenerate).toHaveBeenCalledWith("b-ready", "Preguntas muy generales");
  });

  it("cada banco dice si se ambientó en la empresa o se generó solo con el cargo", async () => {
    const withoutContext = position("contador", "Contador", "ready", { bank: bank({ id: "b-plain", usesContext: false }) });
    await render(makeBanks({ overview: overviewWith([POSITIONS[1], withoutContext]) }));
    expect(rowOf("Vendedor").textContent).toContain("Con contexto de la empresa");
    expect(rowOf("Contador").textContent).toContain("Solo con el cargo");
  });
});

describe("Por cargo: publicación automática", () => {
  const toggle = () => container.querySelector(".banks-summary input[type=checkbox]");

  it("pausarla pide motivo; reanudarla no", async () => {
    const banks = makeBanks();
    await render(banks);
    expect(toggle().checked).toBe(true);
    await click(toggle());
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog.textContent).toContain("Pausar la publicación automática");
    await typeInto(dialog.querySelector("textarea"), "Revisar preguntas antes");
    await click(button("Pausar", dialog));
    expect(banks.setAutoPublish).toHaveBeenCalledWith(false, "Revisar preguntas antes");

    const paused = makeBanks({ overview: overviewWith(POSITIONS, { autoPublish: { enabled: false, pausedAt: "2026-06-01T12:00:00Z", pausedReason: "Revisar preguntas antes", pausedBy: "Laura" } }) });
    await render(paused);
    expect(container.querySelector(".banks-summary").textContent).toContain("Pausada");
    expect(container.querySelector(".banks-summary").textContent).toContain("Revisar preguntas antes — Laura");
    await click(toggle());
    expect(paused.setAutoPublish).toHaveBeenCalledWith(true);
  });
});
