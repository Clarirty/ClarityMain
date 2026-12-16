import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import AreaPriorityAccordion from "./AreaPriorityAccordion";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const AREA = {
  id: "Metodologías", name: "Metodologías", score: 8, peopleBelow: 2,
  subcategories: [
    { name: "Gestión de proyectos", skills: [{ id: "s1", name: "Jira", score: 0 }] },
    { name: "Agilidad", skills: [{ id: "s2", name: "Scrum", score: 30 }] },
    { name: "Calidad", skills: [{ id: "s3", name: "Auditoría", score: 80 }] },
  ],
};

let root;
let container;
beforeEach(() => { container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); });
afterEach(() => { act(() => root.unmount()); container.remove(); });

const press = (label) => act(() => container.querySelector(`button[aria-label="${label}"]`).click());

describe("AreaPriorityAccordion", () => {
  it("recorre las subcategorías con las flechas, de la más baja a la más alta, y vuelve al inicio", () => {
    act(() => root.render(<AreaPriorityAccordion areas={[AREA]} person={null} threshold={70} />));
    const shown = () => container.querySelector(".admin-dashboard__subcategory").textContent;
    expect(shown()).toContain("Gestión de proyectos");
    expect(shown()).toContain("Jira");
    expect(shown()).toContain("1 de 3");
    press("Subcategoría siguiente");
    expect(shown()).toContain("Scrum");
    expect(shown()).toContain("2 de 3");
    press("Subcategoría anterior");
    press("Subcategoría anterior");
    expect(shown()).toContain("Auditoría");
    expect(shown()).toContain("3 de 3");
  });

  it("una subcategoría sin habilidades calificadas se ve como \"Sin evaluar\", sin porcentaje", () => {
    const area = { ...AREA, subcategories: [AREA.subcategories[0], { name: "Colaboración", skills: [] }] };
    act(() => root.render(<AreaPriorityAccordion areas={[area]} person={null} threshold={70} />));
    const shown = () => container.querySelector(".admin-dashboard__subcategory").textContent;
    expect(shown()).toContain("Jira");
    expect(shown()).toContain("1 de 2");
    press("Subcategoría siguiente");
    expect(shown()).toContain("Colaboración");
    expect(shown()).toContain("Sin evaluar");
    expect(shown()).toContain("2 de 2");
    expect(container.querySelector(".admin-dashboard__subcategory-skill.is-unevaluated strong")).toBeNull();
  });

  it("con una sola subcategoría no muestra flechas", () => {
    act(() => root.render(<AreaPriorityAccordion areas={[{ ...AREA, subcategories: AREA.subcategories.slice(0, 1) }]} person={null} threshold={70} />));
    expect(container.querySelector(".admin-dashboard__subcategory-arrow")).toBeNull();
    expect(container.textContent).not.toContain("1 de 1");
  });
});
