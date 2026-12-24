import { describe, expect, it } from "vitest";
import { getPanel, panelMenuItems } from "./panelItems";

const labels = (user, current) => panelMenuItems(user, current).map((item) => item.label);
const currentOf = (user, current) => panelMenuItems(user, current).filter((item) => item.current).map((item) => item.id);

describe("panelMenuItems: «Mis paneles» con el panel actual resaltado", () => {
  it("quien solo tiene un panel no ve la lista", () => {
    expect(panelMenuItems({ role: "Usuario" }, "employee")).toEqual([]);
    expect(panelMenuItems({ role: "Provider" }, "provider")).toEqual([]);
  });

  it("un admin que también se capacita ve ambos paneles, con el actual marcado", () => {
    const admin = { role: "Admin", adminsTrain: true };
    expect(labels(admin, "admin")).toEqual(["Panel de administración", "Panel de usuario"]);
    expect(currentOf(admin, "admin")).toEqual(["admin"]);
    expect(currentOf(admin, "employee")).toEqual(["employee"]);
  });

  it("un admin sin capacitación no ve la lista", () => {
    expect(labels({ role: "Admin", adminsTrain: false }, "admin")).toEqual([]);
  });

  it("el acceso de proveedor se suma a cualquier rol, en el orden fijo de los paneles", () => {
    const developer = { role: "Developer", providerAccess: { providerId: "p1" } };
    expect(labels(developer, "developer")).toEqual(["Panel de Clarity", "Panel de proveedor"]);
    expect(labels(developer, "provider")).toEqual(["Panel de Clarity", "Panel de proveedor"]);
    expect(currentOf(developer, "provider")).toEqual(["provider"]);
  });

  it("getPanel da el nombre corto y la ruta de inicio", () => {
    expect(getPanel("employee")).toMatchObject({ shortLabel: "Usuario", path: "/employee/dashboard" });
  });
});
