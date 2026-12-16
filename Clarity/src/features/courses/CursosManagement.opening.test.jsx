import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Se prueba solo el orquestador: los hooks y las pantallas hijas se reemplazan por versiones mínimas.
vi.mock("@/auth/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("./hooks/useCourseCatalog", () => ({
  useCourseCatalog: () => ({
    isLoading: false, error: null, loadCourses: vi.fn(), context: {}, taxonomy: [], contentNeeds: [], stats: {}, filters: {},
    families: [], familyByCourseId: new Map(), canCreateVersion: false,
    filteredCourses: [{ id: "light", lesson_count: 3 }, { id: "full", content_blocks: [{}, {}] }],
  }),
}));
vi.mock("./hooks/useCourseActions", () => ({
  useCourseActions: (args) => ({ courseHandlers: { onPreview: args.openPreview, onEdit: args.openEditWizard }, versionsFamilyKey: null, handleSaveCourse: vi.fn() }),
}));
vi.mock("./components/CourseGrid/CourseGrid", () => ({
  default: ({ courses, onPreview, onEdit }) => (
    <div>
      {courses.map((course) => (
        <span key={course.id}>
          <button type="button" data-testid={`preview-${course.id}`} onClick={() => onPreview(course)} />
          <button type="button" data-testid={`edit-${course.id}`} onClick={() => onEdit(course)} />
        </span>
      ))}
    </div>
  ),
}));
vi.mock("./components/CourseViewer/CourseViewer", () => ({ default: ({ course }) => <p data-testid="viewer">{course.id}:{course.content_blocks.length}</p> }));
vi.mock("./components/CourseWizard/CourseWizard", () => ({ default: ({ initialData }) => <p data-testid="wizard">{initialData.id}:{initialData.content_blocks.length}</p> }));
vi.mock("./components/CourseCatalogToolbar/CourseCatalogToolbar", () => ({ default: () => null }));
vi.mock("./components/CourseActionDialogs/CourseActionDialogs", () => ({ default: () => null }));

import { ToastProvider } from "@/components/feedback";
import CursosManagement from "./CursosManagement";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const getCourse = vi.fn();
const byId = (id) => container.querySelector(`[data-testid="${id}"]`);

async function show() {
  await act(async () => root.render(<ToastProvider><CursosManagement api={{ getCourse }} /></ToastProvider>));
}

beforeEach(() => {
  getCourse.mockReset().mockResolvedValue({ id: "light", content_blocks: [{}, {}, {}] });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("CursosManagement: abrir un curso de la lista", () => {
  it("un curso de lista (sin contenido) se pide completo antes de verlo", async () => {
    await show();
    await act(async () => byId("preview-light").click());
    expect(getCourse).toHaveBeenCalledWith("light");
    expect(byId("viewer").textContent).toBe("light:3");
  });

  it("para editar también se pide completo", async () => {
    await show();
    await act(async () => byId("edit-light").click());
    expect(getCourse).toHaveBeenCalledTimes(1);
    expect(byId("wizard").textContent).toBe("light:3");
  });

  it("un curso que ya trae su contenido se abre sin pedirlo otra vez", async () => {
    await show();
    await act(async () => byId("preview-full").click());
    expect(getCourse).not.toHaveBeenCalled();
    expect(byId("viewer").textContent).toBe("full:2");
  });

  it("dos clics seguidos piden el curso una sola vez", async () => {
    let finish;
    getCourse.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await show();
    await act(async () => {
      byId("preview-light").click();
      byId("preview-light").click();
    });
    expect(getCourse).toHaveBeenCalledTimes(1);
    await act(async () => finish({ id: "light", content_blocks: [{}] }));
  });

  it("si no se puede abrir avisa y se queda en el catálogo", async () => {
    getCourse.mockRejectedValue(new Error("No pudimos abrir el curso"));
    await show();
    await act(async () => byId("preview-light").click());
    expect(byId("viewer")).toBeNull();
    expect(byId("preview-light")).not.toBeNull();
    expect(document.body.textContent).toContain("No pudimos abrir el curso");
  });
});
