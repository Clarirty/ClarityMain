import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CourseCard } from "./CourseCard";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const course = (opportunity) => ({ id: "c1", title: "Excel", status: "published", visibility: "global", competencies: [], content_blocks: [], opportunity });
const show = async (opportunity) => act(async () => root.render(<CourseCard course={course(opportunity)} />));

beforeEach(() => { container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

describe("insignias de un curso asignado", () => {
  it("un curso que asignó la empresa lo dice; uno de refuerzo conserva la suya; uno libre no lleva ninguna", async () => {
    await show({ enrollment_origin: "company" });
    expect(container.textContent).toContain("Asignado por tu empresa");
    expect(container.textContent).not.toContain("Refuerzo de tu plan");

    await show({ is_reinforcement: true, enrollment_origin: "diagnostic" });
    expect(container.textContent).toContain("Refuerzo de tu plan");
    expect(container.textContent).not.toContain("Asignado por tu empresa");

    await show({ enrollment_origin: "self" });
    expect(container.textContent).not.toContain("Asignado por tu empresa");
    expect(container.textContent).not.toContain("Refuerzo de tu plan");
  });
});

describe("nota interna de audiencia (EMP-01)", () => {
  const publicSinAudiencia = { id: "c1", title: "Excel", status: "published", visibility: "public", competencies: [], content_blocks: [] };
  const render = async (extra) => act(async () => root.render(<CourseCard course={{ ...publicSinAudiencia, ...extra }} />));

  it("quien aprende no ve «Audiencia pendiente de configurar»", async () => {
    await render({ can_manage: false });
    expect(container.textContent).not.toContain("Audiencia pendiente");
  });

  it("quien gestiona el curso sí la ve", async () => {
    await render({ can_manage: true });
    expect(container.textContent).toContain("Audiencia pendiente de configurar");
  });
});
