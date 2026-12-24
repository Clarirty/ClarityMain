import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import CourseDeleteDialog from "./CourseDeleteDialog";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let host;
async function show(props) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const handlers = { onClose: vi.fn(), onConfirm: vi.fn(), onArchiveInstead: vi.fn() };
  await act(async () => root.render(<CourseDeleteDialog isOpen course={{ id: "c1", title: "Excel básico" }} {...handlers} {...props} />));
  return handlers;
}
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
const text = () => document.body.textContent;
const button = (label) => [...document.body.querySelectorAll("button")].find((node) => node.textContent.includes(label));

describe("CourseDeleteDialog", () => {
  it("mientras revisa quién tiene el curso no deja confirmar", async () => {
    await show({ impact: { loading: true } });
    expect(text()).toContain("Revisando quién tiene este curso");
    expect(button("Eliminar curso").disabled).toBe(true);
  });

  it("si nadie lo tiene, lo dice y deja eliminar sin ofrecer archivar", async () => {
    const { onConfirm } = await show({ impact: { data: { status: "published", enrollments: 0, completed: 0, inProgress: 0 } } });
    expect(text()).toContain("Nadie tiene este curso todavía");
    expect(button("Archivar")).toBeUndefined();
    await act(async () => button("Eliminar curso").click());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("si alguien lo tiene, avisa qué se borra y ofrece archivarlo", async () => {
    const { onArchiveInstead } = await show({ impact: { data: { status: "published", enrollments: 3, completed: 1, inProgress: 2 } } });
    expect(text()).toContain("3 personas tienen este curso");
    expect(text()).toContain("2 en curso y 1 terminado");
    expect(text()).toContain("se borran su avance, sus resultados de las pruebas y su plazo");
    // Con personas asignadas hay que escribir el nombre del curso.
    expect(button("Eliminar de todos modos").disabled).toBe(true);
    const input = document.body.querySelector("input");
    const expected = input.closest(".input-wrapper")?.textContent.match(/«(.*)»/)?.[1] ?? document.body.textContent.match(/Escribe «(.*?)» para confirmar/)[1];
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, expected);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(button("Eliminar de todos modos").disabled).toBe(false);
    await act(async () => button("Archivar en su lugar").click());
    expect(onArchiveInstead).toHaveBeenCalledTimes(1);
  });

  it("un borrador no se archiva (nunca estuvo publicado)", async () => {
    await show({ impact: { data: { status: "draft", enrollments: 1, completed: 0, inProgress: 1 } } });
    expect(text()).toContain("1 persona tiene este curso");
    expect(button("Archivar")).toBeUndefined();
  });

  it("si no pudo revisar, avisa que el avance de quien lo tenga también se borra", async () => {
    await show({ impact: { error: "fallo" } });
    expect(text()).toContain("No pudimos revisar cuántas personas lo tienen");
    expect(button("Eliminar curso").disabled).toBe(false);
  });
});
