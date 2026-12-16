import { describe, expect, it } from "vitest";
import { otherPanelItems } from "./panelItems";

const labels = (user, current) => otherPanelItems(user, current).map((item) => item.label);

describe("otherPanelItems: los otros paneles a los que puede entrar", () => {
  it("quien solo tiene un panel no ve ningún acceso", () => {
    expect(otherPanelItems({ role: "Usuario" }, "employee")).toEqual([]);
    expect(otherPanelItems({ role: "Provider" }, "provider")).toEqual([]);
  });

  it("un admin que también se capacita ve el panel de usuario, y desde allí el de administración", () => {
    const admin = { role: "Admin", adminsTrain: true };
    expect(labels(admin, "admin")).toEqual(["Panel de usuario"]);
    expect(labels(admin, "employee")).toEqual(["Panel de administración"]);
  });

  it("un admin sin capacitación no ve el panel de usuario", () => {
    expect(labels({ role: "Admin", adminsTrain: false }, "admin")).toEqual([]);
  });

  it("el acceso de proveedor se suma a cualquier rol y nunca lista el panel actual", () => {
    const developer = { role: "Developer", providerAccess: { providerId: "p1" } };
    expect(labels(developer, "developer")).toEqual(["Panel de proveedor"]);
    expect(labels(developer, "provider")).toEqual(["Panel de Clarity"]);
  });

  it("solo el primer acceso abre el grupo «Mis paneles»", () => {
    const items = otherPanelItems({ role: "Admin", adminsTrain: true, providerAccess: { providerId: "p1" } }, "admin");
    expect(items.map((item) => item.section)).toEqual(["Mis paneles", undefined]);
  });
});
