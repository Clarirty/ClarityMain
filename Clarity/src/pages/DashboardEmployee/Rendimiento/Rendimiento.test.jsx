import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getPerformance = vi.fn();
vi.mock("./services/rendimientoService", () => ({ getPerformance: (...args) => getPerformance(...args) }));
// La gráfica real necesita medir el tamaño de la pantalla; aquí basta con saber qué líneas dibuja.
vi.mock("recharts", () => {
  const Box = ({ children }) => <div>{children}</div>;
  return {
    ResponsiveContainer: Box, LineChart: Box, CartesianGrid: () => null, XAxis: () => null, YAxis: () => null,
    ReferenceLine: () => null, Tooltip: () => null,
    Line: ({ name }) => <span data-testid="line">{name}</span>,
  };
});

import Rendimiento from "./Rendimiento";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const skill = (id, name, current, previous = null) => ({
  skill_id: id, name, current, previous, first: previous,
  change: previous === null ? null : current - previous,
  trend: previous === null ? null : current > previous ? "up" : current < previous ? "down" : "same",
});
// Así llegan del servidor: ordenadas por nombre.
const competencies = [
  skill("a", "Atención al cliente", 80, 60),
  skill("b", "Comunicación", 40, 50),
  skill("c", "Excel", 65, 65),
  skill("d", "Liderazgo", 90),
  skill("e", "Negociación", 55, 30),
];
const performance = (overrides = {}) => ({
  hasData: true,
  threshold: 70,
  history: [{ id: "x1", version: 1, date: "2026-10-01", overall: 50, skills: {} }, { id: "x2", version: 2, date: "2026-11-01", overall: 66, skills: {} }],
  competencies,
  kpis: { current: 66, previous: 50, changeSincePrevious: 16, status: "developing", best: { name: "Liderazgo", score: 90 }, worst: { name: "Comunicación", score: 40 }, exams: 2 },
  ...overrides,
});

let root;
let container;
const text = () => container.textContent;
const names = () => [...container.querySelectorAll(".perf-competency__label")].map(node => node.textContent);
const lines = () => [...container.querySelectorAll('[data-testid="line"]')].map(node => node.textContent);
const row = name => [...container.querySelectorAll(".perf-competency")].find(node => node.textContent.includes(name));
const tab = label => [...container.querySelectorAll('[role="tab"]')].find(node => node.textContent.startsWith(label));
const click = async node => { await act(async () => { node.click(); }); };

const render = async data => {
  getPerformance.mockResolvedValue(data);
  await act(async () => {
    root.render(<MemoryRouter><Rendimiento /></MemoryRouter>);
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  getPerformance.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Rendimiento (trabajador)", () => {
  it("arriba resume el resultado, cuántas están en la meta, la fortaleza y el foco", async () => {
    await render(performance());
    const summary = container.querySelector(".perf-summary");
    expect(summary.textContent).toContain("66%");
    expect(summary.textContent).toContain("En desarrollo");
    expect(summary.textContent).toContain("Meta: 70%");
    expect(summary.textContent).toContain("+16 pts");
    expect(summary.textContent).toContain("2 de 5");
    expect(summary.textContent).toContain("Liderazgo");
    expect(summary.textContent).toContain("Comunicación");
    expect(summary.querySelector(".perf-summary__goal").style.left).toBe("70%");
  });

  it("muestra una sola lista, de la más baja a la más alta, sin las dos columnas de antes", async () => {
    await render(performance());
    expect(names()).toEqual(["Comunicación", "Negociación", "Excel", "Atención al cliente", "Liderazgo"]);
    expect(container.querySelector(".competency-comparison")).toBeNull();
    expect(row("Negociación").textContent).toContain("30%→55%");
    expect(row("Negociación").textContent).toContain("+25 pts");
    expect(row("Comunicación").textContent).toContain("−10 pts");
    expect(row("Liderazgo").textContent).toContain("Primera vez");
    expect(text()).toContain("La raya punteada es la meta de 70%");
  });

  it("el filtro separa las que hay que reforzar de las que están en la meta, con sus conteos", async () => {
    await render(performance());
    expect(tab("Todas").textContent).toBe("Todas5");
    expect(tab("Para reforzar").textContent).toBe("Para reforzar3");
    expect(tab("En meta").textContent).toBe("En meta2");
    await click(tab("En meta"));
    expect(names()).toEqual(["Atención al cliente", "Liderazgo"]);
    await click(tab("Para reforzar"));
    expect(names()).toEqual(["Comunicación", "Negociación", "Excel"]);
  });

  it("sin competencias en la meta lo dice en vez de dejar la lista vacía", async () => {
    await render(performance({ competencies: [skill("b", "Comunicación", 40, 50)] }));
    await click(tab("En meta"));
    expect(text()).toContain("Todavía ninguna llega a la meta");
  });

  it("la gráfica arranca con las tres más bajas y sigue lo que se toca en la lista", async () => {
    await render(performance());
    expect(container.querySelector(".chart-filters")).toBeNull();
    expect(lines()).toEqual(["Comunicación", "Excel", "Negociación"]);
    expect(row("Comunicación").getAttribute("aria-pressed")).toBe("true");
    expect(row("Liderazgo").getAttribute("aria-pressed")).toBe("false");

    await click(row("Liderazgo"));
    expect(lines()).toEqual(["Comunicación", "Excel", "Liderazgo", "Negociación"]);
    expect(row("Liderazgo").getAttribute("aria-pressed")).toBe("true");

    await click(row("Comunicación"));
    expect(lines()).not.toContain("Comunicación");
    // El color del cuadrito de la fila es el de su línea en la leyenda.
    const swatch = row("Liderazgo").querySelector(".perf-competency__swatch").style.backgroundColor;
    expect(swatch).not.toBe("");
  });

  it("si se quitan todas, la gráfica invita a tocar una", async () => {
    await render(performance());
    for (const name of ["Comunicación", "Negociación", "Excel"]) await click(row(name));
    expect(lines()).toEqual([]);
    expect(text()).toContain("Toca una competencia de la lista para ver su evolución aquí.");
  });

  it("con un solo examen no hay comparación: es el punto de partida", async () => {
    await render(performance({
      history: [{ id: "x1", version: 1, date: "2026-10-01", overall: 66, skills: {} }],
      competencies: competencies.map(item => ({ ...item, previous: null, first: null, change: null, trend: null })),
      kpis: { current: 66, changeSincePrevious: null, status: "developing", best: { name: "Liderazgo", score: 90 }, worst: { name: "Comunicación", score: 40 }, exams: 1 },
    }));
    expect(container.querySelector(".perf-summary").textContent).toContain("Tu punto de partida");
    expect(text()).not.toContain("Primera vez");
    expect(text()).not.toContain("pts");
    expect(text()).toContain("Con tu próximo diagnóstico verás cuánto cambió cada una.");
  });

  it("sin exámenes invita a hacer el primero", async () => {
    await render({ hasData: false, history: [], competencies: [], kpis: null });
    expect(text()).toContain("Tu evolución empezará aquí");
    expect(container.querySelector(".perf-summary")).toBeNull();
  });
});
