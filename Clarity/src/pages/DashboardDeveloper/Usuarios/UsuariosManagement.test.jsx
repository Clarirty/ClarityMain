import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({
  createCompany: vi.fn(), listCompanies: vi.fn(), listUsers: vi.fn(), listAdmins: vi.fn(), listAdminInvitations: vi.fn(), listProviders: vi.fn(),
}));
vi.mock("./services/adminService", () => service);
vi.mock("./components/EmpresasTable/EmpresasTable", () => ({ default: ({ companies, onDeleted, onRefresh }) => (
  <><p>Tabla con {companies.length} empresas</p><button type="button" onClick={() => { onDeleted("c1"); onRefresh(); }}>Borrar empresa</button></>
) }));
vi.mock("./components/UsuariosTable/UsuariosTable", () => ({ default: () => <p>Tabla de usuarios</p> }));
vi.mock("./components/AdministradoresPanel/AdministradoresPanel", () => ({ default: () => <p>Panel de administradores</p> }));
vi.mock("./components/ProveedoresTable/ProveedoresTable", () => ({ default: () => <p>Tabla de proveedores</p> }));

import { ToastProvider } from "@/components/feedback";
import UsuariosManagement from "./UsuariosManagement";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
beforeEach(() => {
  Object.values(service).forEach((fn) => fn.mockReset().mockResolvedValue([]));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
const show = async () => { await act(async () => root.render(<ToastProvider><UsuariosManagement /></ToastProvider>)); await act(async () => {}); };
const button = (label) => [...container.querySelectorAll("button")].find((b) => b.textContent.trim() === label);

describe("Usuarios: un error de carga no se muestra como «no hay datos» (DIS-01)", () => {
  it("si falla la lista de empresas muestra el error con «Reintentar», no una tabla vacía", async () => {
    service.listCompanies.mockRejectedValueOnce(new Error("Sin conexión con el servidor."));
    await show();
    expect(container.textContent).toContain("No pudimos cargar esta lista");
    expect(container.textContent).toContain("Sin conexión con el servidor.");
    expect(container.textContent).not.toContain("Tabla con");

    await act(async () => button("Reintentar").click());
    await act(async () => {});
    expect(container.textContent).toContain("Tabla con 0 empresas");
    expect(container.textContent).not.toContain("No pudimos cargar esta lista");
  });

  it("con datos cargados muestra la tabla", async () => {
    service.listCompanies.mockResolvedValue([{ id: "c1", name: "Acme" }]);
    await show();
    expect(container.textContent).toContain("Tabla con 1 empresas");
  });
});

describe("Usuarios: tras borrar, las listas se actualizan", () => {
  it("quita la empresa al momento y recarga también las demás pestañas", async () => {
    service.listCompanies.mockResolvedValueOnce([{ id: "c1", name: "Uno" }, { id: "c2", name: "Dos" }]);
    service.listCompanies.mockReturnValueOnce(new Promise(() => {}));
    await show();
    await act(async () => button("Borrar empresa").click());
    expect(container.textContent).toContain("Tabla con 1 empresas");
    expect(service.listUsers).toHaveBeenCalledTimes(2);
  });
});
