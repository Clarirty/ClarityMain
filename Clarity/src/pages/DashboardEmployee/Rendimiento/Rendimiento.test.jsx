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
  history: [{ id: "x1", version: 1, date: "2026-10-01T12:00:00Z", overall: 50, skills: {} }, { id: "x2", version: 2, date: "2026-11-01T12:00:00Z", overall: 66, skills: {} }],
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
  it("arriba resume el promedio y su cambio, cuántas están en la meta y el foco", async () => {
    await render(performance());
    const summary = container.querySelector(".perf-summary");
    expect(summary.textContent).toContain("66%");
    expect(summary.textContent).toContain("16 pts desde octubre");
    expect(summary.textContent).toContain("2 de 5");
    expect(summary.textContent).toContain("Comunicación");
    expect(summary.textContent).toContain("40%, meta 70%");
  });

  it("muestra una sola lista, de la más baja a la más alta, sin las dos columnas de antes", async () => {
    await render(performance());
    expect(names()).toEqual(["Comunicación", "Negociación", "Excel", "Atención al cliente", "Liderazgo"]);
    expect(container.querySelector(".competency-comparison")).toBeNull();
    expect(row("Negociación").textContent).toContain("55%");
    expect(row("Negociación").textContent).toContain("Por reforzar");
    expect(row("Liderazgo").textContent).toContain("En meta");
    expect(row("Negociación").textContent).toContain("+25 pts");
    expect(row("Comunicación").textContent).toContain("−10 pts");
    expect(row("Liderazgo").textContent).toContain("Primera vez");
    expect(text()).toContain("La meta es 70%");
  });

  it("la gráfica arranca con las tres más bajas y sigue lo que se toca en la lista", async () => {
    await render(performance());
    expect(container.querySelector(".chart-filters")).toBeNull();
    expect(lines()).toEqual(["Promedio", "Comunicación", "Excel", "Negociación"]);
    expect(row("Comunicación").getAttribute("aria-pressed")).toBe("true");
    expect(row("Liderazgo").getAttribute("aria-pressed")).toBe("false");

    await click(row("Liderazgo"));
    expect(lines()).toEqual(["Promedio", "Comunicación", "Excel", "Liderazgo", "Negociación"]);
    expect(row("Liderazgo").getAttribute("aria-pressed")).toBe("true");

    await click(row("Comunicación"));
    expect(lines()).not.toContain("Comunicación");
    // La fila marcada lleva el color de su línea.
    expect(row("Liderazgo").style.getPropertyValue("--series")).toContain("--chart-");
  });

  it("si se quitan todas, queda la línea del promedio", async () => {
    await render(performance());
    for (const name of ["Comunicación", "Negociación", "Excel"]) await click(row(name));
    expect(lines()).toEqual(["Promedio"]);
  });

  it("con un solo examen no hay comparación: es el punto de partida", async () => {
    await render(performance({
      history: [{ id: "x1", version: 1, date: "2026-10-01T12:00:00Z", overall: 66, skills: {} }],
      competencies: competencies.map(item => ({ ...item, previous: null, first: null, change: null, trend: null })),
      kpis: { current: 66, changeSincePrevious: null, status: "developing", best: { name: "Liderazgo", score: 90 }, worst: { name: "Comunicación", score: 40 }, exams: 1 },
    }));
    expect(container.querySelector(".perf-summary").textContent).toContain("Primer diagnóstico");
    expect(text()).not.toContain("Primera vez");
    expect(text()).not.toContain("pts");
    expect(text()).toContain("Con tu segundo diagnóstico verás cómo cambió cada competencia.");
  });

  it("sin exámenes invita a hacer el primero", async () => {
    await render({ hasData: false, history: [], competencies: [], kpis: null });
    expect(text()).toContain("Aún no hay resultados");
    expect(container.querySelector(".perf-summary")).toBeNull();
  });
});
