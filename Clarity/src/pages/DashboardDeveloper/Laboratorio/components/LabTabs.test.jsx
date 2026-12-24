import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ExamsListTab } from "./ExamsListTab";
import { ExamCreatorDialog } from "./ExamCreatorDialog";
import { ExamEditPage } from "@/features/laboratory/components/ExamEditPage";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Laboratorio: lista de exámenes", () => {
  it("muestra el estado en español y los conteos con su plural", async () => {
    const exam = { id: "e1", jobTitle: "Analista", status: "approved", totalQuestions: 1, skillIds: ["a", "b"], user: { full_name: "Ana Pérez", email: "ana@x.co" }, versions: [] };
    await act(async () => root.render(<ExamsListTab existingExams={[exam]} filteredExams={[exam]} setSearchQuery={() => {}} setCompanyFilter={() => {}} onOpenExamForEdit={() => {}} onSwitchToCreator={() => {}} />));

    const text = container.textContent;
    expect(text).toContain("Aprobado");
    expect(text).not.toContain("APPROVED");
    expect(text).toContain("1 pregunta");
    expect(text).toContain("2 habilidades");
  });
});

describe("Laboratorio: creador de examen", () => {
  it("cada habilidad se quita con un botón con nombre accesible (sin carácter suelto)", async () => {
    const onRemove = vi.fn();
    const resolvedData = { source: "gemini", isCached: false, skills: [{ id: "s1", skill: "Liderazgo", description: "Guiar equipos", categoryName: "Blandas" }] };
    await act(async () => root.render(
      <ExamCreatorDialog jobTitle="Analista" setJobTitle={() => {}} availableUsers={[{ id: "u1", full_name: "Ana", role: { name: "Usuario" } }]} selectedUserId="u1" setSelectedUserId={() => {}}
        resolvedData={resolvedData} selectedSkillIds={["s1"]} taxonomyList={[]} setSelectedLibrarySkillId={() => {}} onRemoveSkillFromList={onRemove} />
    ));

    const remove = document.body.querySelector('button[aria-label="Quitar Liderazgo"]');
    expect(remove).not.toBeNull();
    expect(remove.textContent).not.toContain("✕");
    await act(async () => remove.click());
    expect(onRemove).toHaveBeenCalledWith("s1");
    expect(document.body.textContent).toContain("1 de 9");
    expect(document.body.textContent).toContain("Generar examen");
  });
});

describe("Laboratorio: ficha de target en solo lectura", () => {
  it("muestra info del trabajador, respuestas de la empresa y competencias sin controles de edición", async () => {
    const ficha = {
      id: "e1",
      jobTitle: "Contador",
      totalQuestions: 27,
      user: { id: "u1", full_name: "Ana Pérez", email: "ana@claro.co", companies: { name: "Claro" } },
      versions: [{ id: "e1", version: 2, createdAt: "2026-10-25T00:00:00Z", completedAt: null }],
    };
    const resolvedData = {
      skills: [{ id: "s1", skill: "Excel Avanzado", category: "Técnicas y Digitales", subcategory: "Hojas de cálculo", description: "Tablas dinámicas y fórmulas" }],
    };
    const targetContext = {
      worker: { full_name: "Ana Pérez", cargo: "Contador", company_name: "Claro" },
      skillSource: { source: "gemini" },
      personalContext: { goalSummary: "Automatizar cierres contables" },
      companyContext: { answers: { activity: { final: "Servicios de telecomunicaciones en Colombia." } }, details: { industry: "Telecom" } },
    };

    await act(async () => root.render(
      <ExamEditPage
        ficha={ficha}
        jobTitle="Contador"
        resolvedData={resolvedData}
        selectedSkillIds={["s1"]}
        targetContext={targetContext}
        isLoadingTargetContext={false}
        onGenerateNextVersion={() => {}}
        onOpenVersion={() => {}}
        onDownloadReport={() => {}}
        onRequestDeleteVersion={() => {}}
      />
    ));

    expect(container.querySelector("input")).toBeNull();
    expect(container.querySelector("select")).toBeNull();
    expect(container.querySelector('button[aria-label="Quitar Excel Avanzado"]')).toBeNull();
    expect([...container.querySelectorAll("button")].some(btn => btn.textContent.trim() === "Editar")).toBe(false);
    expect(container.textContent).toContain("Solo lectura");
    expect(container.textContent).toContain("Servicios de telecomunicaciones en Colombia.");
    expect(container.textContent).toContain("Automatizar cierres contables");
    expect(container.textContent).toContain("Técnicas y Digitales");
    expect(container.textContent).toContain("Hojas de cálculo");
    expect(container.textContent).toContain("Excel Avanzado");
    expect(container.textContent).toContain("Tablas dinámicas y fórmulas");
  });

  it("ofrece borrar cada versión por separado y descargar solo con el icono", async () => {
    const onDelete = vi.fn();
    const versions = [
      { id: "v2", version: 2, createdAt: "2026-10-25T00:00:00Z", completedAt: null },
      { id: "v1", version: 1, createdAt: "2026-10-20T00:00:00Z", completedAt: null },
    ];
    await act(async () => root.render(<ExamEditPage
      ficha={{ id: "v2", jobTitle: "Analista", user: { id: "u1", full_name: "Ana" }, versions }}
      jobTitle="Analista" resolvedData={{ skills: [] }} selectedSkillIds={[]}
      onGenerateNextVersion={() => {}} onOpenVersion={() => {}} onDownloadReport={() => {}}
      onRequestDeleteVersion={onDelete}
    />));

    expect(container.querySelectorAll('.ver-card')).toHaveLength(2);
    expect(container.querySelector('button[aria-label="Descargar informe PDF de la versión 2"]')?.textContent).toBe("");
    expect(container.querySelector('button[aria-label="Eliminar examen"]')).toBeNull();
    await act(async () => container.querySelector('button[aria-label="Eliminar versión 1"]').click());
    expect(onDelete).toHaveBeenCalledWith(versions[1]);
  });
});
