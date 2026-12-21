import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const apiFetch = vi.fn();
const refresh = vi.fn(async () => ({ route: "/employee/dashboard" }));
vi.mock("@/lib/apiClient", () => ({ apiFetch: (...args) => apiFetch(...args) }));
vi.mock("@/auth/useAuth", () => ({
  useAuth: () => ({ user: { role: "Usuario", company: "Acme", full_name: "ana@acme.co", email: "ana@acme.co" }, refresh }),
}));

const { default: Onboarding } = await import("./Onboarding");
const { ToastProvider } = await import("@/components/feedback");

const json = (body, ok = true) => Promise.resolve({ ok, json: async () => body });
const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

let root;
let container;
const text = () => container.textContent;
const button = (name) => [...container.querySelectorAll("button")].find((b) => b.textContent.toLowerCase().includes(name));
const click = async (el) => { await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await flush(); };
const typeName = async (value) => {
  const input = container.querySelector("input");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

async function reachCargoStep() {
  await act(async () => { root.render(<ToastProvider><MemoryRouter><Onboarding /></MemoryRouter></ToastProvider>); });
  await flush();
  await click(button("comenzar"));
  await typeName("Ana");
  await click(button("continuar"));
}

beforeEach(() => {
  apiFetch.mockReset();
  refresh.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); });

describe("Onboarding", () => {
  it("si no cargan los cargos avisa y permite reintentar, en vez de dejar la lista vacía sin explicación", async () => {
    apiFetch.mockImplementation(() => json({}, false));
    await reachCargoStep();
    expect(text()).toContain("No pudimos cargar los cargos");
    expect(button("reintentar")).toBeTruthy();
  });

  it("si falla el cargo no llega a guardar el nombre, que es lo que cierra el onboarding", async () => {
    apiFetch.mockImplementation((url) => {
      if (url === "/auth/onboarding/positions") return json([{ id: "p1", name: "Analista" }]);
      if (url === "/auth/onboarding/cargo") return json({ error: "No pudimos guardar tu cargo." }, false);
      return json({ success: true });
    });
    await reachCargoStep();
    await click(container.querySelector('[role="combobox"], .select__trigger, button[aria-haspopup]'));
    await click([...document.querySelectorAll('[role="option"]')].find((o) => o.textContent.includes("Analista")));
    await click(button("ingresar a mi panel"));
    const posts = apiFetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([url]) => url);
    expect(posts).toEqual(["/auth/onboarding/cargo"]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("con el cargo guardado, guarda el nombre después y entra al panel", async () => {
    apiFetch.mockImplementation((url) => (url === "/auth/onboarding/positions" ? json([{ id: "p1", name: "Analista" }]) : json({ success: true })));
    await reachCargoStep();
    await click(container.querySelector('[role="combobox"], .select__trigger, button[aria-haspopup]'));
    await click([...document.querySelectorAll('[role="option"]')].find((o) => o.textContent.includes("Analista")));
    await click(button("ingresar a mi panel"));
    const posts = apiFetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([url]) => url);
    expect(posts).toEqual(["/auth/onboarding/cargo", "/auth/onboarding"]);
    expect(refresh).toHaveBeenCalled();
  });
});
