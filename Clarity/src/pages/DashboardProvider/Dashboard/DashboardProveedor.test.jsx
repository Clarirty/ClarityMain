import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ getCourses: vi.fn() }));
vi.mock("../Cursos/services/providerCourseService", () => ({ providerCourseApi: api }));
vi.mock("../Equipo/services/providerTeamService", () => ({ listTeam: vi.fn(async () => []) }));
vi.mock("@/auth/useAuth", () => ({ useAuth: () => ({ user: { providerName: "Prov", providerRole: "instructor" } }) }));

import { ToastProvider } from "@/components/feedback";
import DashboardProveedor from "./DashboardProveedor";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
beforeEach(() => { api.getCourses.mockReset(); container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
const show = async () => { await act(async () => root.render(<MemoryRouter><ToastProvider><DashboardProveedor /></ToastProvider></MemoryRouter>)); await act(async () => {}); };

describe("panel de proveedor: error de carga (DIS-01)", () => {
  it("si fallan los cursos no dice «crea tu primer curso»: ofrece reintentar", async () => {
    api.getCourses.mockRejectedValueOnce(new Error("red")).mockResolvedValueOnce([]);
    await show();
    expect(container.textContent).toContain("No pudimos cargar tus cursos");
    expect(container.textContent).not.toContain("crea tu primer curso");
    const retry = [...container.querySelectorAll("button")].find((b) => b.textContent.trim() === "Reintentar");
    await act(async () => retry.click());
    await act(async () => {});
    expect(container.textContent).toContain("crea tu primer curso");
  });
});
