import React, { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  listUsers: vi.fn(),
  listCompanies: vi.fn(),
  listTaxonomy: vi.fn(),
  listExams: vi.fn(),
  resolveSkills: vi.fn(),
  generateExam: vi.fn(),
  regenerateSkill: vi.fn(),
  saveExam: vi.fn(),
  getExamDetail: vi.fn(),
  getExamReport: vi.fn(),
  getTargetContext: vi.fn(),
  deleteExamVersion: vi.fn(),
  downloadPdf: vi.fn(),
}));
vi.mock("../services/laboratoryApi", () => api);

import { ToastProvider } from "@/components/feedback";
import { useLaboratorio } from "./useLaboratorio";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const person = (id, role = "Usuario") => ({ id, full_name: `Persona ${id}`, role });
const ficha = (id, userId) => ({ id, jobTitle: "Analista", user: { id: userId, full_name: `Persona ${userId}` }, skillIds: ["s1"], versions: [{ id, version: 1 }], questions: [] });
const question = { skill_id: "s1", skill_name: "Liderazgo", question: "¿Qué?", options: ["a", "b"], correct_index: 0 };

// Último valor del hook, copiado desde un efecto (no se reasignan variables durante el render).
const latest = { current: null };
const lab = new Proxy({}, { get: (_target, key) => latest.current[key] });

function Probe() {
  const value = useLaboratorio();
  useEffect(() => {
    latest.current = value;
  });
  return null;
}

let root;

const settle = async () => {
  for (let tick = 0; tick < 6; tick += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
};

async function open({ users = [], exams = [], taxonomy = [] } = {}) {
  api.listUsers.mockResolvedValue(users);
  api.listExams.mockResolvedValue(exams);
  api.listTaxonomy.mockResolvedValue(taxonomy);
  api.listCompanies.mockResolvedValue([]);
  root = createRoot(document.createElement("div"));
  await act(async () => {
    root.render(
      <ToastProvider>
        <Probe />
      </ToastProvider>
    );
  });
  await settle();
}

// Una promesa que se resuelve a mano, para dejar una llamada "en curso".
const deferred = () => {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
};

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
});

afterEach(async () => {
  await act(async () => root?.unmount());
});

describe("useLaboratorio: personas disponibles", () => {
  it("no ofrece al equipo de Clarity ni a quien ya tiene examen, y elige la primera disponible", async () => {
    await open({ users: [person("u1"), person("u2"), person("d1", "Developer")], exams: [ficha("e1", "u1")] });
    expect(lab.availableUsers.map((item) => item.id)).toEqual(["u2"]);
    expect(lab.selectedUserId).toBe("u2");
  });

  it("al abrir la ficha de alguien que ya tiene examen conserva a esa persona seleccionada", async () => {
    const existing = ficha("e1", "u1");
    await open({ users: [person("u1"), person("u2")], exams: [existing] });
    await act(async () => lab.handleOpenExamForEdit(existing));
    expect(lab.activeTab).toBe("edit");
    expect(lab.selectedUserId).toBe("u1");
    expect(lab.editingFicha.id).toBe("e1");
  });
});

describe("useLaboratorio: listado", () => {
  it("filtra las fichas por texto", async () => {
    await open({ users: [person("u1"), person("u2")], exams: [ficha("e1", "u1"), { ...ficha("e2", "u2"), jobTitle: "Contador" }] });
    await act(async () => lab.setListSearchQuery("contad"));
    expect(lab.filteredExams.map((item) => item.id)).toEqual(["e2"]);
  });
});

describe("useLaboratorio: ficha lateral", () => {
  it("al cambiar el cargo carga las habilidades nuevas antes de permitir otra versión", async () => {
    const existing = ficha("e1", "u1");
    api.getTargetContext.mockResolvedValue({ worker: { cargo: 'Contadora' } });
    api.resolveSkills.mockResolvedValue({ jobTitle: 'Contadora', skills: [{ id: 's2', skill: 'Contabilidad' }] });
    await open({ users: [person("u1")], exams: [existing] });
    await act(async () => lab.handleOpenExamForEdit(existing));
    await settle();
    expect(api.resolveSkills).toHaveBeenCalledWith('Contadora');
    expect(lab.jobTitle).toBe('Contadora');
    expect(lab.selectedSkillIds).toEqual(['s2']);
  });

  it("no vuelve a abrir una versión si se cerró la ficha durante la carga", async () => {
    const existing = ficha("e1", "u1");
    const gate = deferred();
    api.getExamDetail.mockReturnValue(gate.promise);
    await open({ users: [person("u1")], exams: [existing] });
    await act(async () => lab.handleOpenExamForEdit(existing));
    await act(async () => { lab.handleOpenVersion(existing.versions[0]); });
    await act(async () => lab.leaveToList());
    await act(async () => gate.resolve({ exam: existing.versions[0], questions: [] }));
    expect(lab.activeTab).toBe("list");
    expect(lab.versionDetail).toBeNull();
  });
});

describe("useLaboratorio: no repite acciones con doble clic", () => {
  it("generar el examen dos veces seguidas llama una sola vez a la IA", async () => {
    const gate = deferred();
    api.generateExam.mockReturnValue(gate.promise);
    await open({ users: [person("u1")] });
    await act(async () => lab.setJobTitle("Analista"));
    await act(async () => {
      lab.handleGenerateExam();
      lab.handleGenerateExam();
    });
    expect(api.generateExam).toHaveBeenCalledTimes(1);
    expect(lab.isGenerating).toBe(true);
    await act(async () => gate.resolve({ questions: [question], nextVersion: 1, adaptive: null }));
    expect(lab.activeTab).toBe("confirm");
    expect(lab.isGenerating).toBe(false);
  });

  it("guardar dos veces seguidas llama una sola vez al servidor", async () => {
    api.generateExam.mockResolvedValue({ questions: [question], nextVersion: 1, adaptive: null });
    const gate = deferred();
    api.saveExam.mockReturnValue(gate.promise);
    await open({ users: [person("u1")] });
    await act(async () => lab.handleGenerateExam());
    await act(async () => {
      lab.handleSave();
      lab.handleSave();
    });
    expect(api.saveExam).toHaveBeenCalledTimes(1);
    await act(async () => gate.resolve({ exam: { version: 1 } }));
  });

  it("borrar el examen dos veces seguidas llama una sola vez al servidor", async () => {
    const existing = ficha("e1", "u1");
    const gate = deferred();
    api.deleteExamVersion.mockReturnValue(gate.promise);
    await open({ users: [person("u1")], exams: [existing] });
    await act(async () => lab.setExamToDelete(existing.versions[0]));
    await act(async () => {
      lab.handleDeleteExamVersion();
      lab.handleDeleteExamVersion();
    });
    expect(api.deleteExamVersion).toHaveBeenCalledTimes(1);
    expect(lab.isDeleting).toBe(true);
    await act(async () => gate.resolve({ success: true }));
    expect(lab.examToDelete).toBeNull();
    expect(lab.activeTab).toBe("list");
  });

  it("al borrar una versión conserva abierta la ficha si quedan versiones", async () => {
    const existing = { ...ficha("v2", "u1"), versions: [{ id: "v2", version: 2 }, { id: "v1", version: 1 }] };
    const remaining = { ...ficha("v1", "u1"), versions: [{ id: "v1", version: 1 }] };
    api.deleteExamVersion.mockResolvedValue({ success: true });
    await open({ users: [person("u1")], exams: [existing] });
    await act(async () => lab.handleOpenExamForEdit(existing));
    api.listExams.mockResolvedValue([remaining]);
    await act(async () => lab.setExamToDelete(existing.versions[0]));
    await act(async () => lab.handleDeleteExamVersion());
    expect(api.deleteExamVersion).toHaveBeenCalledWith("v2");
    expect(lab.activeTab).toBe("edit");
    expect(lab.editingFicha.id).toBe("v1");
  });
});

describe("useLaboratorio: guardado con retención", () => {
  it("si el servidor pide confirmar qué versión se elimina, lo deja a la vista y no guarda a medias", async () => {
    api.generateExam.mockResolvedValue({ questions: [question], nextVersion: 4, adaptive: null });
    api.saveExam.mockRejectedValue(Object.assign(new Error("confirma"), { code: "RETENTION_CONFIRMATION_REQUIRED", details: { toDelete: [{ id: "v1", version: 1 }] } }));
    await open({ users: [person("u1")] });
    await act(async () => lab.handleGenerateExam());
    await act(async () => lab.handleSave());
    expect(lab.retentionPrompt).toEqual({ toDelete: [{ id: "v1", version: 1 }] });
    expect(lab.activeTab).toBe("confirm");
  });
});

describe("useLaboratorio: editar la versión vigente", () => {
  const detail = { questions: [{ id: "q1", skill_id: "s1", skill_name: "Liderazgo", question: "¿Qué?", options: ["a", "b"], correct_index: 1, rationale: null, facet: null, difficulty: null }] };

  it("la lista no trae las preguntas: se piden al abrir la edición y quedan listas para revisar", async () => {
    api.getExamDetail.mockResolvedValue(detail);
    await open({ users: [person("u1")], exams: [ficha("e1", "u1")] });
    await act(async () => lab.handleOpenExamForEdit(ficha("e1", "u1")));
    await act(async () => lab.handleEditCurrentVersion());
    expect(api.getExamDetail).toHaveBeenCalledWith("e1");
    expect(lab.editableQuestions).toEqual([expect.objectContaining({ question_id: "q1", skill_id: "s1", skill_name: "Liderazgo", correct_index: 1, rationale: "" })]);
    expect(lab.activeTab).toBe("review");
  });

  it("dos clics seguidos piden el examen una sola vez", async () => {
    const gate = deferred();
    api.getExamDetail.mockReturnValue(gate.promise);
    await open({ users: [person("u1")], exams: [ficha("e1", "u1")] });
    await act(async () => lab.handleOpenExamForEdit(ficha("e1", "u1")));
    await act(async () => {
      lab.handleEditCurrentVersion();
      lab.handleEditCurrentVersion();
    });
    expect(api.getExamDetail).toHaveBeenCalledTimes(1);
    await act(async () => gate.resolve(detail));
  });

  it("si no se puede abrir, se queda en la ficha y no deja preguntas a medias", async () => {
    api.getExamDetail.mockRejectedValue(new Error("No encontramos ese examen."));
    await open({ users: [person("u1")], exams: [ficha("e1", "u1")] });
    await act(async () => lab.handleOpenExamForEdit(ficha("e1", "u1")));
    await act(async () => lab.handleEditCurrentVersion());
    expect(lab.activeTab).toBe("edit");
    expect(lab.editableQuestions).toEqual([]);
  });
});
