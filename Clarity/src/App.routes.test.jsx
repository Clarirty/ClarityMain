import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Humo de rutas: cada pantalla que se carga bajo demanda tiene que descargarse
// y dibujarse con la sesión de su rol. No comprueba la lógica de cada página,
// solo que el código dividido en trozos llega completo.

const baseUser = {
  id: "u1",
  firstName: "Ana",
  full_name: "Ana Pérez",
  email: "ana@client.test",
  accountStatus: "active",
  onboardingCompleted: true,
  companyContextCompleted: true,
  cargoStatus: "confirmed",
  providerAccess: null,
  adminsTrain: false,
};

const USERS = {
  Developer: { ...baseUser, role: "Developer", route: "/developer/dashboard", isClarityTeam: true },
  Admin: { ...baseUser, role: "Admin", route: "/admin/dashboard" },
  Usuario: { ...baseUser, role: "Usuario", route: "/employee/dashboard" },
  Provider: { ...baseUser, role: "Provider", route: "/provider/dashboard", providerRole: "owner", providerName: "Corporación X" },
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let root;
let container;

function stubApi(user) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => {
      if (String(url).endsWith("/auth/me")) return json(user ? { authenticated: true, user } : { authenticated: false, user: null });
      return json({ error: "sin datos en la prueba" }, 404);
    })
  );
}

async function visit(path) {
  window.history.pushState({}, "", path);
  container = document.createElement("div");
  root = createRoot(container);
  await act(async () => {
    root.render(<App />);
  });
  // Deja resolver las importaciones dinámicas y las cargas iniciales de cada página. Espera la condición (no un número
  // fijo de turnos): con la máquina ocupada la primera importación de una página puede tardar segundos.
  for (let tick = 0; tick < 1000; tick += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    if (!container.querySelector(".page-loader") && container.textContent.trim().length > 0) break;
  }
  return container;
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  // jsdom no trae matchMedia (lo usan los menús laterales) ni ResizeObserver (lo usan los gráficos).
  window.matchMedia ??= (query) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(async () => {
  await act(async () => root?.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ROUTES = [
  ["Developer", "/developer/dashboard"],
  ["Developer", "/developer/usuarios"],
  ["Developer", "/developer/cursos"],
  ["Developer", "/developer/tickets"],
  ["Developer", "/developer/laboratorio"],
  ["Developer", "/developer/settings"],
  ["Admin", "/admin/dashboard"],
  ["Admin", "/admin/empresas"],
  ["Admin", "/admin/info-empresa"],
  ["Admin", "/admin/cohortes"],
  ["Admin", "/admin/soporte"],
  ["Provider", "/provider/dashboard"],
  ["Provider", "/provider/cursos"],
  ["Provider", "/provider/equipo"],
  ["Usuario", "/employee/dashboard"],
  ["Usuario", "/employee/cursos"],
  ["Usuario", "/employee/evaluaciones"],
  ["Usuario", "/employee/rendimiento"],
];

// La primera importación de cada página puede tardar varios segundos con la caché fría o la máquina ocupada: el límite por prueba lo permite.
describe("rutas cargadas bajo demanda", { timeout: 20000 }, () => {
  it.each(ROUTES)("%s: %s se descarga y se dibuja", async (role, path) => {
    stubApi(USERS[role]);
    const page = await visit(path);

    expect(window.location.pathname).toBe(path);
    expect(page.querySelector(".page-loader")).toBeNull();
    expect(page.textContent.trim().length).toBeGreaterThan(20);
    // El ErrorBoundary de la aplicación muestra esta pantalla si una página revienta al dibujarse.
    expect(page.textContent).not.toContain("Algo salió mal");
  });

  it.each([
    ["/privacidad", /Política de tratamiento de datos personales/],
    ["/terminos", /Términos y condiciones de uso/],
  ])("%s es pública: se dibuja sin sesión, con el navbar y el pie de página", async (path, title) => {
    stubApi(null);
    const page = await visit(path);
    expect(window.location.pathname).toBe(path);
    expect(page.querySelector("h1").textContent).toMatch(title);
    expect(page.querySelector(".navbar")).not.toBeNull();
    expect(page.querySelector(".site-footer")).not.toBeNull();
  });

  it("un profesor del proveedor que escribe /provider/equipo vuelve al panel", async () => {
    stubApi({ ...USERS.Provider, providerRole: "instructor" });
    await visit("/provider/equipo");
    expect(window.location.pathname).toBe("/provider/dashboard");
  });

  it("un rol sin permiso para el panel va a la pantalla de acceso denegado", async () => {
    stubApi(USERS.Usuario);
    const page = await visit("/developer/dashboard");
    expect(window.location.pathname).toBe("/forbidden");
    expect(page.textContent.length).toBeGreaterThan(10);
  });

  it.each([
    ["un Developer", () => USERS.Developer],
    ["un Admin cuya empresa no lo capacita", () => ({ ...USERS.Admin, adminsTrain: false })],
  ])("%s no entra al panel de empleado escribiendo la URL", async (_who, makeUser) => {
    stubApi(makeUser());
    await visit("/employee/dashboard");
    expect(window.location.pathname).toBe("/forbidden");
  });

  it("un Admin cuya empresa sí lo capacita entra al panel de empleado", async () => {
    stubApi({ ...USERS.Admin, adminsTrain: true });
    await visit("/employee/dashboard");
    expect(window.location.pathname).toBe("/employee/dashboard");
  });

  it("sin sesión, una ruta de panel lleva al login", async () => {
    stubApi(null);
    await visit("/employee/cursos");
    expect(window.location.pathname).toBe("/login");
  });

  it("los pasos posteriores al login también se cargan", async () => {
    stubApi({ ...USERS.Usuario, onboardingCompleted: false });
    const page = await visit("/employee/dashboard");
    expect(window.location.pathname).toBe("/onboarding");
    expect(page.querySelector(".page-loader")).toBeNull();
    expect(page.textContent.length).toBeGreaterThan(20);
  });

  it("una ruta que no existe muestra la página 404", async () => {
    stubApi(USERS.Usuario);
    const page = await visit("/no-existe");
    expect(page.textContent).toMatch(/404|no encontr/i);
  });
});
