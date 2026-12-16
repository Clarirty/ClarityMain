import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ExamGeneratedConfirm } from "./ExamGeneratedConfirm";
import { describeCompanyContext } from "../utils/describeCompanyContext";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

const props = {
  person: { full_name: "Ana Pérez" },
  jobTitle: "Auxiliar de bodega",
  competencies: [{ name: "Comunicación efectiva", count: 3 }],
  total: 3,
  version: 1,
  adaptive: { hasHistory: false },
  onChangeSkills: () => {},
  onContinue: () => {},
};

const render = (extra = {}) => act(async () => root.render(<ExamGeneratedConfirm {...props} {...extra} />));

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ExamGeneratedConfirm: contexto de la empresa", () => {
  it("dice que se aplicó el contexto y de dónde salió", async () => {
    await render({ context: { used: true, source: "profile", reason: null } });
    expect(container.textContent).toContain("Contexto de la empresa");
    expect(container.textContent).toContain("Aplicado (perfil de la empresa)");
  });

  it("explica por qué no se aplicó", async () => {
    await render({ context: { used: false, source: "none", reason: "no_context" } });
    expect(container.textContent).toContain("No aplicado: la empresa aún no completa su cuestionario");
  });

  it("no muestra la ficha si el servidor no informa nada o el motivo es desconocido", async () => {
    await render({ context: undefined });
    expect(container.textContent).not.toContain("Contexto de la empresa");
    await render({ context: { used: false, source: "none", reason: "not_configured" } });
    expect(container.textContent).not.toContain("Contexto de la empresa");
  });

  it("describeCompanyContext cubre las respuestas de respaldo", () => {
    expect(describeCompanyContext({ used: true, source: "answers" })).toBe("Aplicado (respuestas de la empresa)");
    expect(describeCompanyContext({ used: false, reason: "insufficient" })).toContain("insuficiente");
    expect(describeCompanyContext({ used: false, reason: "error" })).toContain("no se pudo leer");
    expect(describeCompanyContext(null)).toBeNull();
  });
});
