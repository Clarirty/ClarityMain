import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("@/lib/apiRequest", () => ({ apiRequest: (...args) => apiRequest(...args) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/components/feedback", async importOriginal => ({ ...(await importOriginal()), useToast: () => toast }));

import { MemoryRouter } from "react-router-dom";
import EquipoManagement from "./EquipoManagement";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const member = (id, name, role = "Usuario", status = "active") => ({
  id, name, email: `${id}@x.co`, cargo: "Analista", role, status,
  courses: { total: 0, active: 0, completed: 0, overdue: 0 }, diagnostic: { pending: false, score: null }, skills: [], gaps: [], needsAttention: false,
});

let root;
let container;
const team = [member("u1", "Ana Pérez"), member("a1", "Jefa Admin", "Admin"), member("u3", "Inactivo Gómez", "Usuario", "inactive")];

const mountTeam = async (members = team, adminsTrain = false) => {
  apiRequest.mockImplementation(async path => {
    if (path === "/company-profile/team") return { members, adminsTrain };
    if (path === "/company-profile/assignable-courses") return { courses: [{ id: "c1", title: "Excel", dueDays: 30 }] };
    if (path === "/company-profile/assignments") return { summary: { assigned: 1 }, results: [] };
    if (path === "/company-profile/positions") return { positions: [] };
    if (path === "/streak/team") return { members: [] };
    if (path === "/company-profile/groups") return { groups: [] };
    throw new Error(path);
  });
  await act(async () => root.render(<MemoryRouter><EquipoManagement /></MemoryRouter>));
  await act(async () => {});
};
const buttonByText = text => [...document.body.querySelectorAll("button")].find(button => button.textContent.trim().startsWith(text));
const teamCalls = () => apiRequest.mock.calls.filter(([path]) => path === "/company-profile/team").length;

beforeEach(() => { container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); apiRequest.mockReset(); toast.success.mockReset(); toast.error.mockReset(); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); document.body.innerHTML = ""; });

describe("Equipo: asignar cursos", () => {
  it("el botón de la barra abre el diálogo solo con las personas a las que se les puede asignar (activas y con rol Usuario)", async () => {
    await mountTeam();
    await act(async () => buttonByText("Asignar curso").click());
    await act(async () => {});
    const names = [...document.body.querySelectorAll(".people-list__row strong")].map(item => item.textContent);
    expect(names).toEqual(["Ana Pérez"]);
  });

  it("si la empresa capacita a sus administradores, el Admin activo también aparece para asignarle un curso", async () => {
    await mountTeam(team, true);
    await act(async () => buttonByText("Asignar curso").click());
    await act(async () => {});
    const names = [...document.body.querySelectorAll(".people-list__row strong")].map(item => item.textContent);
    expect(names).toEqual(["Ana Pérez", "Jefa Admin"]);
  });

  it("sin personas asignables el botón queda deshabilitado", async () => {
    await mountTeam([member("a1", "Jefa Admin", "Admin")]);
    expect(buttonByText("Asignar curso").disabled).toBe(true);
  });

  it("desde el perfil de una persona se abre con ella marcada; al asignar avisa y recarga el equipo", async () => {
    await mountTeam();
    await act(async () => document.body.querySelector(".team-member").click());
    await act(async () => [...document.body.querySelectorAll(".team-profile button")].find(button => button.textContent === "Asignar curso").click());
    await act(async () => {});
    expect(document.body.querySelector(".people-list input").checked).toBe(true);

    await act(async () => document.body.querySelector('.assign-course [role="combobox"]').click());
    await act(async () => [...document.body.querySelectorAll('[role="option"]')].find(option => option.textContent.includes("Excel")).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    const before = teamCalls();
    await act(async () => buttonByText("Asignar a 1 persona").click());
    await act(async () => {});
    expect(toast.success).toHaveBeenCalledWith("1 persona asignada");
    expect(teamCalls()).toBe(before + 1);
    expect(document.body.querySelector(".assign-course")).toBeNull();
  });

  it("el perfil de un administrador no ofrece asignarle cursos", async () => {
    await mountTeam();
    const admin = [...document.body.querySelectorAll(".team-member")].find(row => row.textContent.includes("Jefa Admin"));
    await act(async () => admin.click());
    expect([...document.body.querySelectorAll(".team-profile button")].some(button => button.textContent === "Asignar curso")).toBe(false);
  });
});
