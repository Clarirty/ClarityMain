import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({ getDeveloperMetrics: vi.fn() }));
vi.mock("./services/dashboardService", () => service);

import Dashboard from "./Dashboard";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const METRICS = {
  tickets: {
    pending: 1,
    inProgress: 2,
    resolved: 3,
    urgentCount: 0,
    recent: [
      { id: "t1", title: "No carga el curso", priority: "high", status: "pending", created_at: "2026-05-04T14:30:00Z", companies: { name: "Acme" }, users: { full_name: "Ana Pérez" } },
    ],
  },
  courses: { total: 4, published: 3, draft: 1, examsCount: 1 },
  users: { active: 7 },
  companies: { total: 2 },
};

let root;
let container;

async function renderDashboard() {
  await act(async () => root.render(<MemoryRouter><Dashboard /></MemoryRouter>));
  await act(async () => {});
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("Dashboard del Developer", () => {
  it("muestra las métricas con textos en singular/plural y sentence case", async () => {
    service.getDeveloperMetrics.mockResolvedValue(METRICS);
    await renderDashboard();

    const text = document.body.textContent;
    expect(text).toContain("Panel de desarrollador");
    expect(text).toContain("1 ticket pendiente");
    expect(text).toContain("1 borrador");
    expect(text).toContain("3 cursos activos");
    expect(text).toContain("2 empresas");
    expect(text).toContain("No carga el curso");
    expect(text).not.toMatch(/\(s\)|\(es\)/);
    expect(document.body.querySelector('[role="alert"]')).toBeNull();
  });

  it("ya no muestra el aviso de desafíos (vive en la sección Desafíos)", async () => {
    service.getDeveloperMetrics.mockResolvedValue(METRICS);
    await renderDashboard();

    expect(document.body.textContent).not.toContain("desafíos publicados");
    expect(document.body.textContent).not.toContain("Ir a Desafíos");
  });

  it("la fila de ticket se puede operar con teclado", async () => {
    service.getDeveloperMetrics.mockResolvedValue(METRICS);
    await renderDashboard();

    const row = document.body.querySelector(".recent-ticket-row");
    expect(row.getAttribute("role")).toBe("button");
    expect(row.tabIndex).toBe(0);
  });

  it("si la carga falla avisa en vez de mostrar ceros como si todo estuviera al día", async () => {
    service.getDeveloperMetrics.mockRejectedValue(new Error("sin red"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await renderDashboard();

    expect(document.body.querySelector('[role="alert"]').textContent).toContain("No pudimos cargar las métricas");
    expect(document.body.textContent).not.toContain("Tickets al día");
    spy.mockRestore();
  });
});
