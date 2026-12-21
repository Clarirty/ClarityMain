import React, { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/feedback";
import { useCourseActions } from "./useCourseActions";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const api = {
  createCourse: vi.fn(),
  updateCourse: vi.fn(),
  deleteCourse: vi.fn(),
  submitCourseForReview: vi.fn(),
  reviewCourse: vi.fn(),
  claimReview: vi.fn(),
  releaseReview: vi.fn(),
  withdrawFromReview: vi.fn(),
  createNewVersion: vi.fn(),
  getDeletionImpact: vi.fn(),
  setCourseStatus: vi.fn(),
};
const loadCourses = vi.fn();
const course = { id: "c1", title: "Curso" };

// Último valor del hook, copiado desde un efecto (no se reasignan variables durante el render).
const latest = { current: null };
const actions = new Proxy({}, { get: (_target, key) => latest.current[key] });
const deferred = () => {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
};

function Probe() {
  const value = useCourseActions({ api, reviewMode: false, loadCourses, familyByCourseId: new Map(), setCurrentView: vi.fn(), setSelectedCourse: vi.fn(), openPreview: vi.fn(), openEditWizard: vi.fn() });
  useEffect(() => { latest.current = value; });
  return null;
}

let root;
beforeEach(async () => {
  Object.values(api).forEach((fn) => fn.mockReset().mockResolvedValue({ version: 2 }));
  loadCourses.mockReset().mockResolvedValue();
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<ToastProvider><Probe /></ToastProvider>));
});
afterEach(async () => { await act(async () => root.unmount()); });

describe("useCourseActions: una acción de cada tipo a la vez", () => {
  it("dos confirmaciones seguidas de eliminar borran el curso una sola vez", async () => {
    const gate = deferred();
    api.deleteCourse.mockReturnValue(gate.promise);
    await act(async () => actions.courseHandlers.onDelete(course));
    await act(async () => {
      actions.dialogs.onConfirmDelete();
      actions.dialogs.onConfirmDelete();
    });
    expect(api.deleteCourse).toHaveBeenCalledTimes(1);
    expect(actions.dialogs.isDeleting).toBe(true);
    await act(async () => gate.resolve({}));
    expect(actions.dialogs.isDeleting).toBe(false);
    expect(loadCourses).toHaveBeenCalledTimes(1);
  });

  it("dos confirmaciones seguidas de enviar a revisión envían el curso una sola vez", async () => {
    const gate = deferred();
    api.submitCourseForReview.mockReturnValue(gate.promise);
    await act(async () => actions.courseHandlers.onSubmitReview(course));
    await act(async () => {
      actions.dialogs.onConfirmSubmit();
      actions.dialogs.onConfirmSubmit();
    });
    expect(api.submitCourseForReview).toHaveBeenCalledTimes(1);
    await act(async () => gate.resolve({}));
  });

  it("dos confirmaciones seguidas de aprobar registran una sola decisión", async () => {
    const gate = deferred();
    api.reviewCourse.mockReturnValue(gate.promise);
    await act(async () => actions.courseHandlers.onReview(course, "approved"));
    await act(async () => {
      actions.dialogs.onConfirmReview("todo bien");
      actions.dialogs.onConfirmReview("todo bien");
    });
    expect(api.reviewCourse).toHaveBeenCalledTimes(1);
    expect(api.reviewCourse).toHaveBeenCalledWith("c1", "approved", "todo bien");
    await act(async () => gate.resolve({}));
  });

  it("tomar y liberar una revisión no se pisan: la segunda llamada seguida se ignora", async () => {
    const gate = deferred();
    api.claimReview.mockReturnValue(gate.promise);
    await act(async () => {
      actions.courseHandlers.onClaim(course);
      actions.courseHandlers.onRelease(course);
    });
    expect(api.claimReview).toHaveBeenCalledTimes(1);
    expect(api.releaseReview).not.toHaveBeenCalled();
    await act(async () => gate.resolve({}));
  });

  it("si el servidor rechaza la acción, se puede volver a intentar", async () => {
    api.deleteCourse.mockRejectedValueOnce(new Error("No se pudo eliminar.")).mockResolvedValueOnce({});
    await act(async () => actions.courseHandlers.onDelete(course));
    await act(async () => actions.dialogs.onConfirmDelete());
    expect(api.deleteCourse).toHaveBeenCalledTimes(1);
    expect(actions.dialogs.isDeleting).toBe(false);
    await act(async () => actions.courseHandlers.onDelete(course));
    await act(async () => actions.dialogs.onConfirmDelete());
    expect(api.deleteCourse).toHaveBeenCalledTimes(2);
  });
});

describe("useCourseActions: error al eliminar", () => {
  it("si el servidor rechaza el borrado, el diálogo conserva el curso para reintentar", async () => {
    api.deleteCourse.mockRejectedValueOnce(new Error("Solo un administrador de Clarity puede eliminar cursos."));
    await act(async () => actions.courseHandlers.onDelete(course));
    await act(async () => actions.dialogs.onConfirmDelete());
    expect(actions.dialogs.deleteOpen).toBe(true);
    expect(actions.dialogs.courseToDelete).toEqual(course);
  });
});

describe("useCourseActions: antes de borrar dice qué se pierde", () => {
  it("al pedir borrar consulta cuántas personas tienen el curso", async () => {
    api.getDeletionImpact.mockResolvedValue({ status: "published", enrollments: 3, completed: 1, inProgress: 2 });
    await act(async () => actions.courseHandlers.onDelete(course));
    expect(api.getDeletionImpact).toHaveBeenCalledWith("c1");
    expect(actions.dialogs.deleteImpact).toEqual({ data: { status: "published", enrollments: 3, completed: 1, inProgress: 2 } });
  });

  it("si no puede consultarlo, lo avisa en lugar de callarlo", async () => {
    api.getDeletionImpact.mockRejectedValue(new Error("fallo"));
    await act(async () => actions.courseHandlers.onDelete(course));
    expect(actions.dialogs.deleteImpact).toEqual({ error: "fallo" });
  });

  it("una respuesta tardía de otro curso no pisa la del curso abierto", async () => {
    const slow = deferred();
    api.getDeletionImpact.mockReturnValueOnce(slow.promise).mockResolvedValueOnce({ status: "draft", enrollments: 0, completed: 0, inProgress: 0 });
    await act(async () => actions.courseHandlers.onDelete({ id: "c0", title: "Otro" }));
    await act(async () => actions.courseHandlers.onDelete(course));
    await act(async () => slow.resolve({ status: "published", enrollments: 9, completed: 0, inProgress: 9 }));
    expect(actions.dialogs.deleteImpact.data.enrollments).toBe(0);
  });

  it("archivar en su lugar cambia el estado y no borra", async () => {
    await act(async () => actions.courseHandlers.onDelete(course));
    await act(async () => actions.dialogs.onArchiveInstead());
    expect(api.setCourseStatus).toHaveBeenCalledWith("c1", "archived");
    expect(api.deleteCourse).not.toHaveBeenCalled();
    expect(actions.dialogs.deleteOpen).toBe(false);
    expect(loadCourses).toHaveBeenCalledTimes(1);
  });
});
