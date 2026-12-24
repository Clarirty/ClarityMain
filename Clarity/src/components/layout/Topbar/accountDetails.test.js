import { describe, expect, it } from "vitest";
import { accountDetails } from "./accountDetails";

describe("Menú de cuenta", () => {
  it("muestra rol, empresa y cargo, y omite lo que falta", () => {
    expect(accountDetails({ role: "Usuario", company: "Acme", cargo: "Analista" })).toEqual([["Rol", "Usuario"], ["Empresa", "Acme"], ["Cargo", "Analista"]]);
    expect(accountDetails({ role: "Developer" })).toEqual([["Rol", "Equipo Clarity"]]);
    expect(accountDetails({ role: "Provider", providerRole: "instructor", providerName: "P" })).toEqual([["Rol", "Profesor"], ["Proveedor", "P"]]);
  });
});
