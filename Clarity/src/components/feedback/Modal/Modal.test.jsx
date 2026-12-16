import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import Modal from "./Modal";
import SlideOver from "../../ui/SlideOver/SlideOver";
import Select from "../../form/Select/Select";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

async function mount(element) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(element));
}

const press = (key, target = document.activeElement) =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.style.overflow = "";
});

describe("Modal", () => {
  it("es un diálogo con nombre, mueve el foco adentro y se cierra con Escape", async () => {
    const onClose = vi.fn();
    await mount(<Modal isOpen onClose={onClose} title="Editar"><input aria-label="campo" /></Modal>);

    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.getElementById(dialog.getAttribute("aria-labelledby")).textContent).toBe("Editar");
    expect(dialog.contains(document.activeElement)).toBe(true);

    await press("Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("atrapa el foco con Tab y Shift+Tab", async () => {
    await mount(<Modal isOpen onClose={() => {}} title="T"><input aria-label="campo" /></Modal>);
    const close = document.querySelector(".modal-close");
    const input = document.querySelector("input");

    input.focus();
    await press("Tab");
    expect(document.activeElement).toBe(close);
    close.focus();
    await act(async () => { close.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true })); });
    expect(document.activeElement).toBe(input);
  });

  it("con dos capas, Escape cierra solo la de arriba y el scroll se libera al cerrar la última", async () => {
    const closeBottom = vi.fn();
    const closeTop = vi.fn();
    function Stack() {
      const [top, setTop] = useState(true);
      return (
        <>
          <Modal isOpen onClose={closeBottom} title="Abajo">a</Modal>
          <SlideOver isOpen={top} onClose={() => { closeTop(); setTop(false); }} title="Arriba">b</SlideOver>
        </>
      );
    }
    await mount(<Stack />);
    expect(document.body.style.overflow).toBe("hidden");

    await press("Escape");
    expect(closeTop).toHaveBeenCalledTimes(1);
    expect(closeBottom).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("libera el scroll y devuelve el foco al cerrar", async () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    await mount(<Modal isOpen onClose={() => {}} title="T">x</Modal>);
    await act(async () => root.render(<Modal isOpen={false} onClose={() => {}} title="T">x</Modal>));

    expect(document.body.style.overflow).toBe("");
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe("Select", () => {
  const options = [{ value: "a", label: "Alfa" }, { value: "b", label: "Beta" }, { value: "c", label: "Gamma" }];

  it("se maneja con teclado y Escape cierra la lista sin cerrar el modal", async () => {
    const onClose = vi.fn();
    const onChange = vi.fn();
    await mount(<Modal isOpen onClose={onClose} title="T"><Select label="Letra" options={options} value="a" onChange={onChange} /></Modal>);

    const control = document.querySelector('[role="combobox"]');
    expect(control.getAttribute("aria-expanded")).toBe("false");
    expect(document.querySelector("label").getAttribute("for")).toBe(control.id);

    control.focus();
    await press("Enter");
    expect(control.getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(3);

    await press("Escape");
    expect(control.getAttribute("aria-expanded")).toBe("false");
    expect(onClose).not.toHaveBeenCalled();

    await press("ArrowDown");
    await press("ArrowDown");
    await press("Enter");
    expect(onChange).toHaveBeenCalledWith("b");
    expect(control.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("Modal: opciones para bloquear el cierre mientras se guarda", () => {
  it("con closeOnEscape en falso Escape no cierra, y con el valor por defecto sí", async () => {
    const onClose = vi.fn();
    await mount(<Modal isOpen onClose={onClose} title="Guardando" closeOnEscape={false}>contenido</Modal>);
    await press("Escape");
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => root.render(<Modal isOpen onClose={onClose} title="Libre">contenido</Modal>));
    await press("Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("con hideClose no se dibuja el botón de cerrar", async () => {
    await mount(<Modal isOpen onClose={() => {}} title="Guardando" hideClose>contenido</Modal>);
    expect(document.querySelector('[aria-label="Cerrar modal"]')).toBeNull();
    await act(async () => root.render(<Modal isOpen onClose={() => {}} title="Libre">contenido</Modal>));
    expect(document.querySelector('[aria-label="Cerrar modal"]')).not.toBeNull();
  });
});
