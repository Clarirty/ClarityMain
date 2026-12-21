import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import EmployeeHeader from "./EmployeeHeader";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
beforeEach(() => { container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
const show = (employee) => act(async () => root.render(<EmployeeHeader employee={employee} />));

describe("cabecera del dashboard del empleado (EMP-08)", () => {
  it("muestra el cargo, no el rol interno ni un «General» inventado", async () => {
    await show({ firstName: "Ana", role: "Usuario", cargo: "Analista de datos" });
    expect(container.textContent).toContain("Analista de datos");
    expect(container.textContent).not.toContain("Usuario");
    expect(container.textContent).not.toContain("General");
  });

  it("sin cargo no muestra el rol interno", async () => {
    await show({ firstName: "Ana", role: "Admin", cargo: null });
    expect(container.textContent).not.toContain("Admin");
    expect(container.textContent).not.toContain("General");
  });
});
