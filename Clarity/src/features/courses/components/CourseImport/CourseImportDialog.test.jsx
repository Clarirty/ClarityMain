import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const previewCourseImport = vi.fn();
const runCourseImport = vi.fn();
vi.mock("../../services/courseService", () => ({
  previewCourseImport: (...args) => previewCourseImport(...args),
  runCourseImport: (...args) => runCourseImport(...args),
}));

import CourseImportDialog from "./CourseImportDialog";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
let onClose;
let onImported;

const file = (name, content) => ({ name, size: content.length, text: async () => content });
const button = (text) => [...document.body.querySelectorAll("button")].find((item) => item.textContent.includes(text));
const drop = (files) => act(async () => {
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { files } });
  document.body.querySelector(".course-import__drop").dispatchEvent(event);
  await new Promise((resolve) => setTimeout(resolve, 0));
});

const PREVIEW = {
  courses: [
    { file: "excel.md", line: 1, title: "Excel básico", competencies: ["Excel Básico"], status: "ready", errors: [], modules: [{ type: "rich_text" }, { type: "quiz", questions: 2 }] },
    { file: "otro.md", line: 1, title: "Con error", competencies: [], status: "error", errors: [{ line: 22, message: "La pregunta 1 no tiene respuesta correcta." }], modules: [] },
  ],
  totals: { ready: 1, exists: 0, error: 1 },
};

beforeEach(async () => {
  previewCourseImport.mockReset().mockResolvedValue(PREVIEW);
  runCourseImport.mockReset().mockResolvedValue({
    results: [{ file: "excel.md", line: 1, title: "Excel básico", status: "created", id: "c1", errors: [] }],
    totals: { created: 1, skipped: 0, error: 0 },
  });
  onClose = vi.fn();
  onImported = vi.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<CourseImportDialog isOpen onClose={onClose} onImported={onImported} />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("CourseImportDialog: carga masiva de cursos", () => {
  it("revisa los archivos, muestra los errores con su línea y crea solo los listos", async () => {
    expect(button("Revisar archivos").disabled).toBe(true);
    await drop([file("excel.md", "# Excel básico"), file("otro.md", "# Con error"), file("notas.pdf", "x")]);
    expect(document.body.textContent).toContain("excel.md");
    expect(document.body.textContent).toContain("otro.md");
    expect(document.body.textContent).toContain("Solo se aceptan archivos .md: notas.pdf.");

    await act(async () => button("Revisar archivos").click());
    expect(previewCourseImport).toHaveBeenCalledWith([{ name: "excel.md", content: "# Excel básico" }, { name: "otro.md", content: "# Con error" }]);
    expect(document.body.textContent).toContain("excel.md · 1 lectura · 1 quiz · Excel Básico");
    expect(document.body.textContent).toContain("Línea 22 La pregunta 1 no tiene respuesta correcta.");

    await act(async () => button("Crear 1 curso como borrador").click());
    expect(runCourseImport).toHaveBeenCalledWith([{ name: "excel.md", content: "# Excel básico" }, { name: "otro.md", content: "# Con error" }]);
    expect(document.body.textContent).toContain("Creado como borrador");

    await act(async () => button("Listo").click());
    expect(onImported).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("si no hay cursos listos no deja crear nada", async () => {
    previewCourseImport.mockResolvedValueOnce({ ...PREVIEW, totals: { ready: 0, exists: 0, error: 2 } });
    await drop([file("cursos.md", "# X")]);
    await act(async () => button("Revisar archivos").click());
    expect(button("No hay cursos listos").disabled).toBe(true);
    expect(runCourseImport).not.toHaveBeenCalled();
  });

  it("muestra el error del servidor sin perder los archivos elegidos", async () => {
    previewCourseImport.mockRejectedValueOnce(new Error("Puedes cargar hasta 50 cursos por vez."));
    await drop([file("cursos.md", "# X")]);
    await act(async () => button("Revisar archivos").click());
    expect(document.body.textContent).toContain("Puedes cargar hasta 50 cursos por vez.");
    expect(document.body.textContent).toContain("cursos.md");
  });
});
