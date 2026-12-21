import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const toast = { error: vi.fn(), info: vi.fn(), success: vi.fn() };
let auth;
vi.mock("../../auth/useAuth", () => ({ useAuth: () => auth }));
vi.mock("../../components/feedback", async (importOriginal) => ({ ...(await importOriginal()), useToast: () => toast }));
const navigateSpy = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => navigateSpy }));

const { default: Login } = await import("./Login");

let root;
let container;
async function visit(url) {
  await act(async () => { root.render(<MemoryRouter initialEntries={[url]}><Login /></MemoryRouter>); });
}

beforeEach(() => {
  Object.values(toast).forEach((fn) => fn.mockReset());
  navigateSpy.mockReset();
  auth = { user: null, isLoading: false, loginWithGoogle: vi.fn() };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); });

describe("Login", () => {
  it("si Google reconoció a la persona pero no tiene invitación en Clarity, se lo explica en vez de volver en silencio", async () => {
    await visit("/login?sso=ok");
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error.mock.calls[0][0]).toMatch(/no tiene invitación/);
  });

  it("sin ?sso=ok no muestra ese aviso", async () => {
    await visit("/login");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("con sesión, un returnTo interno se respeta", async () => {
    auth = { user: { route: "/employee/dashboard" }, isLoading: false, loginWithGoogle: vi.fn() };
    await visit("/login?returnTo=/admin/cohortes");
    expect(navigateSpy).toHaveBeenCalledWith("/admin/cohortes", { replace: true });
  });

  it("con sesión, un returnTo que apunta fuera del sitio se ignora y va a su panel", async () => {
    auth = { user: { route: "/employee/dashboard" }, isLoading: false, loginWithGoogle: vi.fn() };
    await visit("/login?returnTo=//sitio-malo.com");
    expect(navigateSpy).toHaveBeenCalledWith("/employee/dashboard", { replace: true });
  });
});
