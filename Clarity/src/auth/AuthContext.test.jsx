import React, { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiFetch } from "../lib/apiClient";
import { AuthProvider } from "./AuthContext";
import ProtectedRoute from "./ProtectedRoute";
import { useAuth } from "./useAuth";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const activeUser = {
  id: "u1",
  role: "Admin",
  route: "/admin",
  accountStatus: "active",
  onboardingCompleted: true,
  companyContextCompleted: true,
  cargoStatus: "confirmed",
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let meResponses;
let fetchMock;
let root;
let container;

// Último valor del contexto, copiado desde un efecto (no se reasignan variables durante el render).
const latest = { current: null };
const auth = new Proxy({}, { get: (_target, key) => latest.current[key] });

function Probe() {
  const value = useAuth();
  useEffect(() => {
    latest.current = value;
  });
  return null;
}

async function mountProvider() {
  container = document.createElement("div");
  root = createRoot(container);
  await act(async () => {
    root.render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
  });
}

beforeEach(() => {
  meResponses = [() => json({ authenticated: true, user: activeUser })];
  fetchMock = vi.fn(async (url) => {
    if (String(url).endsWith("/auth/me")) return (meResponses.length > 1 ? meResponses.shift() : meResponses[0])();
    return json({ error: "No autenticado" }, 401);
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  await act(async () => root?.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const meCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/auth/me")).length;

describe("AuthProvider: identidad inicial", () => {
  it("carga la identidad cuando hay sesión", async () => {
    await mountProvider();
    expect(auth.isLoading).toBe(false);
    expect(auth.user).toMatchObject({ id: "u1", role: "Admin" });
    expect(auth.isAuthenticated).toBe(true);
    expect(auth.hadSession).toBe(true);
    expect(auth.identityError).toBe(false);
  });

  it("sin sesión no es un error: simplemente no hay usuario", async () => {
    meResponses = [() => json({ authenticated: false, user: null })];
    await mountProvider();
    expect(auth.user).toBeNull();
    expect(auth.hadSession).toBe(false);
    expect(auth.identityError).toBe(false);
  });

  it("si el backend falla (500) no se confunde con 'sin sesión'", async () => {
    meResponses = [() => json({ error: "boom" }, 500)];
    await mountProvider();
    expect(auth.isLoading).toBe(false);
    expect(auth.user).toBeNull();
    expect(auth.identityError).toBe(true);
  });

  it("si no hay conexión tampoco se confunde con 'sin sesión'", async () => {
    meResponses = [() => Promise.reject(new TypeError("Failed to fetch"))];
    await mountProvider();
    expect(auth.identityError).toBe(true);
    expect(auth.user).toBeNull();
  });

  it("un fallo puntual al refrescar conserva a la persona que ya estaba dentro (VIS-09)", async () => {
    meResponses = [() => json({ authenticated: true, user: activeUser }), () => json({ error: "boom" }, 500)];
    await mountProvider();
    expect(auth.user).toMatchObject({ id: "u1" });
    await act(async () => { await auth.refresh(); });
    expect(auth.user).toMatchObject({ id: "u1" });
    expect(auth.identityError).toBe(false);
  });

  it("refresh limpia el error cuando el backend vuelve", async () => {
    meResponses = [() => json({ error: "boom" }, 500), () => json({ authenticated: true, user: activeUser })];
    await mountProvider();
    expect(auth.identityError).toBe(true);
    await act(async () => {
      await auth.refresh();
    });
    expect(auth.identityError).toBe(false);
    expect(auth.user).toMatchObject({ id: "u1" });
  });
});

describe("AuthProvider: la sesión se pierde a mitad de uso", () => {
  it("un 401 de cualquier llamada deja al usuario sin sesión, como sesión vencida", async () => {
    await mountProvider();
    await act(async () => {
      await apiFetch("/tickets");
    });
    expect(auth.user).toBeNull();
    expect(auth.isAuthenticated).toBe(false);
    expect(auth.hadSession).toBe(true);
  });

  it.each(["suspended", "company_inactive"])("una cuenta bloqueada (%s) vuelve a leer la identidad", async (code) => {
    await mountProvider();
    const before = meCalls();
    meResponses = [() => json({ authenticated: true, user: { ...activeUser, accountStatus: code } })];
    fetchMock.mockImplementationOnce(async () => json({ error: "Sin acceso", code }, 403));
    await act(async () => {
      await apiFetch("/tickets");
    });
    expect(meCalls()).toBe(before + 1);
    expect(auth.user.accountStatus).toBe(code);
  });

  it("un 403 de permisos no toca la sesión", async () => {
    await mountProvider();
    const before = meCalls();
    fetchMock.mockImplementationOnce(async () => json({ error: "No autorizado" }, 403));
    await act(async () => {
      await apiFetch("/api/admin/companies");
    });
    expect(meCalls()).toBe(before);
    expect(auth.user).toMatchObject({ id: "u1" });
  });
});

describe("ProtectedRoute", () => {
  const renderRoutes = async (initialPath = "/admin") => {
    container = document.createElement("div");
    root = createRoot(container);
    await act(async () => {
      root.render(
        <AuthProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route element={<ProtectedRoute allow={["Admin"]} />}>
                <Route path="/admin" element={<p>panel</p>} />
              </Route>
              <Route path="/login" element={<p>pantalla de login</p>} />
              <Route path="/session-expired" element={<p>sesión vencida</p>} />
              <Route path="/error" element={<p>error del servidor</p>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      );
    });
    return container.textContent;
  };

  it("deja entrar a quien tiene sesión y rol", async () => {
    expect(await renderRoutes()).toBe("panel");
  });

  it("sin sesión va al login", async () => {
    meResponses = [() => json({ authenticated: false, user: null })];
    expect(await renderRoutes()).toBe("pantalla de login");
  });

  it("si el backend no responde va a la pantalla de error, no al login", async () => {
    meResponses = [() => json({ error: "boom" }, 500)];
    expect(await renderRoutes()).toBe("error del servidor");
  });

  it("si la sesión se pierde mientras navega, va a sesión vencida", async () => {
    await renderRoutes();
    await act(async () => {
      await apiFetch("/tickets");
    });
    expect(container.textContent).toBe("sesión vencida");
  });
});
