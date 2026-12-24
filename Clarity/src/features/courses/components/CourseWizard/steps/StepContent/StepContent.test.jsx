import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import StepContent from "./StepContent";
import { ToastProvider } from "@/components/feedback";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const block = (id, title, order) => ({ id, type: "rich_text", title, order, data: { text: "" } });
const THREE = [block("a", "Primero", 0), block("b", "Segundo", 1), block("c", "Tercero", 2)];

let root;
let container;

const titles = () => [...container.querySelectorAll(".piece-card__custom-title")].map((node) => node.textContent);
const cards = () => [...container.querySelectorAll(".piece-card")];

const dragEvent = (type) => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  event.dataTransfer = { effectAllowed: "", dropEffect: "", setData() {} };
  return event;
};
const fire = (node, type) => act(async () => void node.dispatchEvent(dragEvent(type)));

// Padre que aplica los cambios, como hace el asistente de cursos.
function Controlled({ initial, spy }) {
  const [blocks, setBlocks] = useState(initial);
  return (
    <StepContent
      blocks={blocks}
      onChange={(next) => {
        spy(next);
        setBlocks(next);
      }}
    />
  );
}

beforeEach(() => {
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
});

async function renderBlocks(blocks, extra = {}) {
  await act(async () => {
    root.render(<ToastProvider><StepContent blocks={blocks} onChange={() => {}} {...extra} /></ToastProvider>);
  });
}

describe("StepContent: la lista sigue a los bloques que recibe", () => {
  it("muestra los bloques en su orden", async () => {
    await renderBlocks(THREE);
    expect(titles()).toEqual(["Primero", "Segundo", "Tercero"]);
  });

  it("cuando el padre cambia los bloques, la lista se actualiza", async () => {
    await renderBlocks(THREE);
    await renderBlocks([THREE[2], THREE[0]]);
    expect(titles()).toEqual(["Tercero", "Primero"]);
  });

  it("sin bloques muestra el aviso de que el curso no tiene piezas", async () => {
    await renderBlocks([]);
    expect(container.textContent).toContain("El curso no tiene piezas de contenido");
  });

  it("sin la propiedad blocks (valor por defecto) se dibuja sin entrar en bucle", async () => {
    await act(async () => {
      root.render(<ToastProvider><StepContent onChange={() => {}} /></ToastProvider>);
    });
    expect(container.textContent).toContain("El curso no tiene piezas de contenido");
  });
});

describe("StepContent: reordenar arrastrando", () => {
  it("al arrastrar una pieza sobre otra, la lista se reordena al instante", async () => {
    await renderBlocks(THREE);
    await fire(cards()[0], "dragstart");
    await fire(cards()[1], "dragenter");
    expect(titles()).toEqual(["Segundo", "Primero", "Tercero"]);
  });

  it("mientras se arrastra, un cambio de los bloques del padre no deshace el orden provisional", async () => {
    await renderBlocks(THREE);
    await fire(cards()[0], "dragstart");
    await fire(cards()[1], "dragenter");

    await renderBlocks([...THREE]);
    expect(titles()).toEqual(["Segundo", "Primero", "Tercero"]);
  });

  it("al soltar avisa del nuevo orden con la posición actualizada de cada pieza", async () => {
    const spy = vi.fn();
    await act(async () => {
      root.render(<ToastProvider><Controlled initial={THREE} spy={spy} /></ToastProvider>);
    });
    await fire(cards()[0], "dragstart");
    await fire(cards()[2], "dragenter");
    await fire(cards()[2], "dragend");

    const [reordered] = spy.mock.calls.at(-1);
    expect(reordered.map((item) => [item.title, item.order])).toEqual([
      ["Segundo", 0],
      ["Tercero", 1],
      ["Primero", 2],
    ]);
    expect(titles()).toEqual(["Segundo", "Tercero", "Primero"]);
  });

  it("si el padre no aplica el orden, al terminar el arrastre la lista vuelve a lo que el padre tiene", async () => {
    await renderBlocks(THREE);
    await fire(cards()[0], "dragstart");
    await fire(cards()[1], "dragenter");
    await fire(cards()[1], "dragend");
    expect(titles()).toEqual(["Primero", "Segundo", "Tercero"]);
  });
});

describe("StepContent: edición de una pieza", () => {
  it("el detalle muestra la pieza elegida (por defecto la primera)", async () => {
    await renderBlocks(THREE);
    const detailTitle = () => container.querySelector(".detail-editor-card__title-input").value;
    expect(detailTitle()).toBe("Primero");
    await act(async () => container.querySelectorAll(".piece-card__main")[1].click());
    expect(detailTitle()).toBe("Segundo");
  });

  it("subir, bajar y duplicar cambian el orden que recibe el padre", async () => {
    const spy = vi.fn();
    await act(async () => root.render(<ToastProvider><Controlled initial={THREE} spy={spy} /></ToastProvider>));
    await act(async () => container.querySelector('[aria-label="Bajar pieza Primero"]').click());
    expect(titles()).toEqual(["Segundo", "Primero", "Tercero"]);
    await act(async () => container.querySelector('[aria-label="Duplicar pieza Tercero"]').click());
    expect(titles()).toEqual(["Segundo", "Primero", "Tercero", "Tercero (copia)"]);
    const [last] = spy.mock.calls.at(-1);
    expect(new Set(last.map((item) => item.id)).size).toBe(4);
    expect(last.map((item) => item.order)).toEqual([0, 1, 2, 3]);
  });

  it("avisa qué piezas faltan para publicar", async () => {
    await renderBlocks(THREE);
    expect(container.textContent).toContain("Falta para publicar");
    expect(container.textContent).toContain("Lección sin contenido");
  });
});

describe("StepContent: quitar una pieza pide confirmación", () => {
  const dialogButton = (text) => [...document.body.querySelectorAll(".modal-footer button")].find((button) => button.textContent.trim() === text);

  it("confirmar la quita y reordena el resto", async () => {
    const spy = vi.fn();
    await act(async () => root.render(<ToastProvider><Controlled initial={THREE} spy={spy} /></ToastProvider>));
    await act(async () => container.querySelector('[aria-label="Eliminar pieza Segundo"]').click());
    expect(spy).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("«Segundo»");
    await act(async () => dialogButton("Eliminar pieza").click());
    expect(titles()).toEqual(["Primero", "Tercero"]);
    expect(spy.mock.calls.at(-1)[0].map((item) => item.order)).toEqual([0, 1]);
  });

  it("cancelar no quita nada", async () => {
    const spy = vi.fn();
    await act(async () => root.render(<ToastProvider><Controlled initial={THREE} spy={spy} /></ToastProvider>));
    await act(async () => container.querySelector('[aria-label="Eliminar pieza Primero"]').click());
    await act(async () => dialogButton("Cancelar").click());
    expect(spy).not.toHaveBeenCalled();
    expect(titles()).toEqual(["Primero", "Segundo", "Tercero"]);
  });
});
