import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/apiRequest", () => ({ apiRequest: request }));

import SeguimientoManagement from "./SeguimientoManagement";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const member = (overrides) => ({
  id: "u1", name: "Ana Gómez", cargo: "Analista", role: "Usuario", status: "active",
  courses: { total: 2, active: 1, completed: 1, overdue: 0 },
  diagnostic: { pending: false, score: 80 },
  gaps: [], needsAttention: false, ...overrides,
});

let root;
let container;

async function open(members) {
  request.mockResolvedValue({ members });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<SeguimientoManagement />); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
}

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.restoreAllMocks();
});

describe("SeguimientoManagement: prioridades", () => {
  it("una persona marcada solo por una competencia baja muestra cuál y con qué puntaje", async () => {
    await open([member({ needsAttention: true, gaps: [{ id: "s1", name: "Excel", score: 50 }] })]);
    const text = container.textContent;
    expect(text).toContain("Ana Gómez");
    expect(text).toContain("Competencia por reforzar");
    expect(text).toContain("Excel (50 %)");
  });

  it("explica en el texto de la sección que las competencias bajas también cuentan", async () => {
    await open([member()]);
    expect(container.textContent).toContain("competencias por debajo del 70 %");
    expect(container.textContent).toContain("Todo al día");
  });

  it("con varias competencias usa el plural", async () => {
    await open([member({ needsAttention: true, gaps: [{ id: "a", name: "Excel", score: 40 }, { id: "b", name: "SQL", score: 60 }] })]);
    expect(container.textContent).toContain("Competencias por reforzar");
    expect(container.textContent).toContain("SQL (60 %)");
  });
});
