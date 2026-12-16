import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SkillFormModal from "./SkillFormModal";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const items = [
  { id: "1", skill: "Liderazgo", category: "Blandas", subcategory: "Equipos", description: "Guiar equipos" },
  { id: "2", skill: "Excel avanzado", category: "Técnicas", subcategory: "Ofimática", description: "Hojas de cálculo" },
];

let root;
let container;

const noop = () => {};

async function render(props) {
  await act(async () => {
    root.render(<SkillFormModal isOpen onClose={noop} onSave={noop} items={items} {...props} />);
  });
}

const modal = () => document.body;
const inputValues = () => [...modal().querySelectorAll("input, textarea")].map((field) => field.value);
const saveButton = () => [...modal().querySelectorAll("button")].find((button) => /Guardar cambios|Crear habilidad|Guardando/.test(button.textContent));
const setValue = (field, value) =>
  act(async () => {
    const prototype = field.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("SkillFormModal: el formulario sigue a los datos que recibe", () => {
  it("al editar una habilidad existente carga sus datos y permite guardar", async () => {
    await render({ initialData: items[0] });
    expect(inputValues()).toContain("Liderazgo");
    expect(inputValues()).toContain("Guiar equipos");
    expect(modal().textContent).toContain("Editar habilidad de la taxonomía");
    expect(saveButton().disabled).toBe(false);
  });

  it("con una categoría nueva (que no existe en la lista) la deja en el campo de texto", async () => {
    await render({ initialData: { id: "9", skill: "Negociación", category: "Comerciales", subcategory: "Ventas", description: "Cerrar acuerdos" } });
    expect(inputValues()).toContain("Comerciales");
    expect(inputValues()).toContain("Ventas");
    expect(inputValues()).toContain("Negociación");
    expect(saveButton().disabled).toBe(false);
  });

  it("al crear una nueva no trae datos y el botón de crear queda bloqueado", async () => {
    await render({ initialData: null });
    expect(inputValues()).not.toContain("Liderazgo");
    expect(modal().textContent).toContain("Agregar nueva habilidad");
    expect(saveButton().disabled).toBe(true);
  });

  it("al pasar a editar otra habilidad reemplaza los datos anteriores", async () => {
    await render({ initialData: items[0] });
    expect(inputValues()).toContain("Liderazgo");

    await render({ initialData: items[1] });
    expect(inputValues()).toContain("Excel avanzado");
    expect(inputValues()).not.toContain("Liderazgo");
  });

  it("al cerrar y volver a abrir para crear una nueva, el formulario se limpia", async () => {
    await render({ initialData: items[0] });
    await render({ initialData: items[0], isOpen: false });
    await render({ initialData: null });
    expect(inputValues()).not.toContain("Liderazgo");
    expect(saveButton().disabled).toBe(true);
  });

  it("lo que se escribe se conserva mientras los datos de entrada no cambian", async () => {
    await render({ initialData: null });
    const skillField = [...modal().querySelectorAll("input")].find((field) => field.value === "");
    await setValue(skillField, "Comunicación");
    expect(inputValues()).toContain("Comunicación");

    // Mismo contenido, mismas referencias: no hay motivo para reiniciar lo escrito.
    await render({ initialData: null });
    expect(inputValues()).toContain("Comunicación");
  });

  it("sin la lista de habilidades (valor por defecto) se dibuja sin entrar en bucle", async () => {
    await act(async () => {
      root.render(<SkillFormModal isOpen onClose={noop} onSave={noop} initialData={null} />);
    });
    expect(modal().textContent).toContain("Agregar nueva habilidad");
  });

  it("una habilidad con el nombre de otra existente se detecta como duplicada", async () => {
    await render({ initialData: { ...items[1], id: "2" } });
    const skillField = [...modal().querySelectorAll("input")].find((field) => field.value === "Excel avanzado");
    await setValue(skillField, "liderazgo");
    expect(saveButton().disabled).toBe(true);
  });
});

describe("SkillFormModal: no guarda dos veces", () => {
  it("dos envíos seguidos del formulario (doble Enter o doble clic) llaman a onSave una sola vez", async () => {
    let finish;
    const onSave = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    await render({ initialData: items[0], onSave });
    const form = modal().querySelector("form");
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(saveButton().disabled).toBe(true);
    await act(async () => finish());
    expect(saveButton().disabled).toBe(false);
  });
});

describe("SkillFormModal: si guardar falla", () => {
  it("el modal sigue abierto con lo escrito cuando onSave devuelve false", async () => {
    const onClose = vi.fn();
    const onSave = vi.fn().mockResolvedValue(false);
    await render({ initialData: items[0], onSave, onClose });
    await act(async () => saveButton().click());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(inputValues()).toContain("Liderazgo");
  });

  it("se cierra cuando el guardado sale bien", async () => {
    const onClose = vi.fn();
    await render({ initialData: items[0], onSave: vi.fn().mockResolvedValue(true), onClose });
    await act(async () => saveButton().click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
