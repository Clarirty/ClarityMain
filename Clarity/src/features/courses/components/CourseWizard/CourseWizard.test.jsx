import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/auth/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", company_id: "c1" } }) }));

import CourseWizard from "./CourseWizard";
import { ToastProvider } from "@/components/feedback";
import { WIZARD_DRAFT_KEY } from "../../constants/courseConfig";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Borrador por persona y empresa, como lo guarda el asistente.
const DRAFT_KEY = `${WIZARD_DRAFT_KEY}:u1:c1`;

const course = (id, title) => ({
  id,
  title,
  description: `Descripción de ${title}`,
  competencies: ["Liderazgo"],
  status: "draft",
  thumbnail_url: "",
  content_blocks: [],
});

const context = { role: "Developer", companies: [], can_create: true };
const taxonomy = [{ id: "s1", skill: "Liderazgo" }];

let root;
let container;

const noop = () => {};

async function render(props = {}) {
  await act(async () => {
    root.render(
      <ToastProvider>
        <CourseWizard onCancel={noop} onSave={noop} context={context} taxonomy={taxonomy} {...props} />
      </ToastProvider>
    );
  });
}

const titleInput = () => container.querySelector("#course-title");
const buttonByText = (text) => [...container.querySelectorAll("button")].find((button) => button.textContent.includes(text));
const setValue = (field, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });

beforeEach(() => {
  sessionStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  sessionStorage.clear();
});

describe("CourseWizard: los datos del formulario", () => {
  it("al crear un curso sin borrador guardado empieza vacío", async () => {
    await render();
    expect(titleInput().value).toBe("");
  });

  it("al crear un curso recupera el borrador guardado en esta pestaña", async () => {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ title: "Borrador", description: "x", competencies: [], content_blocks: [] }));
    await render();
    expect(titleInput().value).toBe("Borrador");
  });

  it("un borrador guardado en mal estado no rompe la pantalla: empieza vacío y avisa", async () => {
    sessionStorage.setItem(DRAFT_KEY, "{no es json");
    await render();
    expect(titleInput().value).toBe("");
    expect(container.textContent).toContain("No pudimos recuperar el borrador");
  });

  it("al editar un curso carga sus datos y no usa el borrador", async () => {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ title: "Borrador", description: "x", competencies: [], content_blocks: [] }));
    await render({ initialData: course("c1", "Curso uno") });
    expect(titleInput().value).toBe("Curso uno");
  });

  it("lo que se escribe se conserva mientras el curso a editar no cambia", async () => {
    await render({ initialData: course("c1", "Curso uno") });
    await setValue(titleInput(), "Título editado");
    await render({ initialData: course("c1", "Curso uno") });
    expect(titleInput().value).toBe("Título editado");
  });
});

describe("CourseWizard: borrador automático", () => {
  it("un curso nuevo guarda el borrador a los 800 ms de escribir", async () => {
    vi.useFakeTimers();
    await render();
    await setValue(titleInput(), "Mi curso");
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
    await act(async () => vi.advanceTimersByTime(800));
    expect(JSON.parse(sessionStorage.getItem(DRAFT_KEY)).title).toBe("Mi curso");
  });

  it("al cerrar antes de los 800 ms guarda igualmente lo último escrito", async () => {
    vi.useFakeTimers();
    await render();
    await setValue(titleInput(), "Casi perdido");
    await act(async () => root.unmount());
    expect(JSON.parse(sessionStorage.getItem(DRAFT_KEY)).title).toBe("Casi perdido");
    root = createRoot(container);
  });

  it("al editar un curso existente no se escribe ningún borrador", async () => {
    vi.useFakeTimers();
    await render({ initialData: course("c1", "Curso uno") });
    await setValue(titleInput(), "Cambio");
    await act(async () => vi.advanceTimersByTime(2000));
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  });
});

describe("CourseWizard: publicación y guardado", () => {
  it("el panel de proveedor (hideStatus) no muestra visibilidad ni audiencia", async () => {
    await render({ context: null, hideStatus: true });
    expect(container.textContent).not.toContain("Visibilidad del curso");
    await render({ initialData: course("c1", "Curso uno"), key: "con-publicacion" });
    await act(async () => buttonByText("Continuar").click());
    await act(async () => buttonByText("Continuar").click());
    expect(container.textContent).toContain("Visibilidad del curso");
  });

  it("dos clics seguidos en guardar llaman a onSave una sola vez", async () => {
    let finish;
    const onSave = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    await render({ initialData: course("c1", "Curso uno"), onSave });
    await act(async () => buttonByText("Continuar").click());
    await act(async () => buttonByText("Continuar").click());
    const save = buttonByText("Guardar");
    await act(async () => {
      save.click();
      save.click();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => finish());
  });
});

describe("CourseWizard: salir con cambios", () => {
  const dialogButton = (text) => [...document.body.querySelectorAll(".modal-footer button")].find((button) => button.textContent.trim() === text);

  it("ofrece guardar y salir cuando el curso se puede guardar", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    await render({ initialData: course("c1", "Curso uno"), onSave });
    await setValue(titleInput(), "Título nuevo");
    await act(async () => buttonByText("Salir").click());
    await act(async () => dialogButton("Guardar y salir").click());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].title).toBe("Título nuevo");
  });

  it("sin título no ofrece guardar, solo seguir o salir", async () => {
    await render({ initialData: course("c1", "Curso uno") });
    await setValue(titleInput(), "");
    await act(async () => buttonByText("Salir").click());
    expect(dialogButton("Guardar y salir")).toBeUndefined();
    expect(dialogButton("Seguir editando")).toBeDefined();
    expect(dialogButton("Salir sin guardar")).toBeDefined();
  });
});

describe("CourseWizard: envío a revisión del proveedor", () => {
  const ready = { ...course("c1", "Curso uno"), due_days: 30, content_blocks: [{ id: "b1", type: "rich_text", title: "Lección", order: 0, data: { text: "<p>Hola</p>" } }] };
  const toLastStep = async () => {
    await act(async () => buttonByText("Continuar").click());
    await act(async () => buttonByText("Continuar").click());
  };

  it("con el curso completo, tras confirmar guarda y envía una sola vez", async () => {
    const onSubmitReview = vi.fn(() => Promise.resolve());
    const onSave = vi.fn();
    await render({ context: null, hideStatus: true, initialData: ready, onSubmitReview, onSave });
    await toLastStep();
    await act(async () => buttonByText("Enviar a revisión").click());
    expect(onSubmitReview).not.toHaveBeenCalled();
    const confirm = [...document.body.querySelectorAll(".modal-footer button")].find((button) => button.textContent.trim() === "Enviar a revisión");
    await act(async () => confirm.click());
    expect(onSubmitReview).toHaveBeenCalledTimes(1);
    expect(onSubmitReview.mock.calls[0][1]).toBe("c1");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("sin plazo ni piezas no deja enviarlo, pero sí guardar el borrador", async () => {
    await render({ context: null, hideStatus: true, initialData: course("c1", "Curso uno"), onSubmitReview: vi.fn() });
    await toLastStep();
    expect(buttonByText("Enviar a revisión").disabled).toBe(true);
    expect(buttonByText("Guardar borrador").disabled).toBe(false);
  });
});
