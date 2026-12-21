import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/apiRequest", () => ({ apiRequest: request }));
vi.mock("@/features/courses/components/CourseQuotaPanel", () => ({ default: () => null }));
vi.mock("@/features/courses/components/CourseDuePolicyPanel", () => ({ default: () => null }));

import EmpresasManagement from "./EmpresasManagement";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const company = (overrides) => ({
  name: "Empresa Azul", active_members: 12, active_positions: 3, owned_courses: 1, course_creation_limit: 5,
  plan_name: null, renewal_date: null, user_limit: null, special_permissions: [], ...overrides,
});

let root;
let container;

async function open(data) {
  request.mockResolvedValue(data);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<EmpresasManagement />); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
}

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.restoreAllMocks();
});

describe("EmpresasManagement: convenio", () => {
  it("no muestra un tope de usuarios que nadie aplica ni «Por definir»", async () => {
    await open(company({ user_limit: 50 }));
    expect(container.textContent).toContain("12");
    expect(container.textContent).not.toContain("/ 50");
    expect(container.textContent).not.toContain("Usuarios permitidos");
    expect(container.textContent).not.toContain("Por definir");
  });

  it("solo muestra el plan y la renovación cuando existen", async () => {
    await open(company());
    expect(container.textContent).not.toContain("Plan");
    expect(container.textContent).not.toContain("Renovación");
    expect(container.textContent).toContain("Cupo de cursos");
  });

  it("con plan y renovación definidos los muestra", async () => {
    await open(company({ plan_name: "Anual", renewal_date: "2027-03-01" }));
    expect(container.textContent).toContain("Anual");
    expect(container.textContent).toContain("Renovación");
  });
});
