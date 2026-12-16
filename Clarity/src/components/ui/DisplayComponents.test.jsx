import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DescriptionList, Disclosure, SlideOver, SummaryCard, Tabs, Tag } from "./index";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const render = async (element) => act(async () => root.render(element));
const click = async (element) => act(async () => element.click());

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("Tag", () => {
  it("lleva su tono como clase y acepta un icono", async () => {
    await render(<Tag tone="success" icon={<svg data-testid="icon" />}>Correcta</Tag>);
    const tag = container.querySelector(".tag");
    expect(tag.className).toContain("tag--success");
    expect(tag.textContent).toBe("Correcta");
    expect(tag.querySelector("svg")).not.toBeNull();
  });

  it("sin tono es neutro", async () => {
    await render(<Tag>Excel</Tag>);
    expect(container.querySelector(".tag").className).toContain("tag--neutral");
  });
});

describe("DescriptionList", () => {
  it("muestra etiqueta y valor, y omite los pares sin valor", async () => {
    await render(<DescriptionList items={[{ label: "Estado", value: "Listo" }, { label: "Retirado", value: null }, { label: "Motivo", value: "" }, { label: "Creado", value: "26 nov" }]} />);
    expect([...container.querySelectorAll("dt")].map((item) => item.textContent)).toEqual(["Estado", "Creado"]);
    expect([...container.querySelectorAll("dd")].map((item) => item.textContent)).toEqual(["Listo", "26 nov"]);
  });

  it("en dos columnas, un valor largo puede ocupar todo el ancho", async () => {
    await render(<DescriptionList columns={2} items={[{ label: "A", value: "uno" }, { label: "B", value: "texto largo", wide: true }]} />);
    expect(container.querySelector(".description-list").className).toContain("description-list--2");
    expect(container.querySelectorAll(".description-list__item--wide")).toHaveLength(1);
  });
});

describe("Disclosure", () => {
  it("sin controlar: arranca cerrada, se abre y se cierra con el botón y avisa su estado accesible", async () => {
    await render(<Disclosure title="Excel" meta="3 preguntas">Contenido</Disclosure>);
    const header = container.querySelector("button");
    expect(header.getAttribute("aria-expanded")).toBe("false");
    expect(container.textContent).not.toContain("Contenido");
    expect(container.textContent).toContain("3 preguntas");

    await click(header);
    expect(header.getAttribute("aria-expanded")).toBe("true");
    expect(container.textContent).toContain("Contenido");
    expect(container.querySelector(`#${header.getAttribute("aria-controls")}`)).not.toBeNull();
    await click(header);
    expect(container.textContent).not.toContain("Contenido");
  });

  it("defaultOpen la abre desde el inicio", async () => {
    await render(<Disclosure title="Excel" defaultOpen>Contenido</Disclosure>);
    expect(container.textContent).toContain("Contenido");
  });

  it("controlada: obedece a `open` y avisa con onToggle sin cambiar sola", async () => {
    const onToggle = vi.fn();
    await render(<Disclosure title="Excel" open={false} onToggle={onToggle}>Contenido</Disclosure>);
    await click(container.querySelector("button"));
    expect(onToggle).toHaveBeenCalledWith(true);
    expect(container.textContent).not.toContain("Contenido"); // sigue cerrada: manda el padre

    await render(<Disclosure title="Excel" open onToggle={onToggle}>Contenido</Disclosure>);
    expect(container.textContent).toContain("Contenido");
  });
});

describe("SummaryCard", () => {
  it("muestra el dato con su etiqueta, apoyo y acción", async () => {
    await render(<SummaryCard icon={<svg />} label="Generación" value="2 trabajos en marcha" description="Se actualiza sola" tone="warning" action={<button type="button">Pausar</button>} />);
    expect(container.querySelector(".summary-card__label").textContent).toBe("Generación");
    expect(container.querySelector(".summary-card__value").textContent).toBe("2 trabajos en marcha");
    expect(container.querySelector(".summary-card__description").textContent).toBe("Se actualiza sola");
    expect(container.querySelector(".summary-card__icon").className).toContain("summary-card__icon--warning");
    expect(container.querySelector(".summary-card__action button").textContent).toBe("Pausar");
  });

  it("sin apoyo ni acción no deja huecos", async () => {
    await render(<SummaryCard icon={<svg />} label="Cola" value="Al día" />);
    expect(container.querySelector(".summary-card__description")).toBeNull();
    expect(container.querySelector(".summary-card__action")).toBeNull();
  });
});

describe("Tabs: variantes", () => {
  const tabs = [{ id: "a", label: "Resumen" }, { id: "b", label: "Preguntas", count: 18 }, { id: "c", label: "Vacía", count: 0 }];

  it("la versión de siempre no cambia: sin clases extra ni contadores", async () => {
    await render(<Tabs tabs={[{ id: "a", label: "Uno" }, { id: "b", label: "Dos" }]} activeTab="a" onChange={() => {}} />);
    expect(container.querySelector(".module-tabs").className.trim()).toBe("module-tabs");
    expect(container.querySelector(".tab-count")).toBeNull();
  });

  it("muestra el contador, incluso en cero, y marca la pestaña activa", async () => {
    await render(<Tabs tabs={tabs} activeTab="b" onChange={() => {}} />);
    expect([...container.querySelectorAll(".tab-count")].map((item) => item.textContent)).toEqual(["18", "0"]);
    expect(container.querySelector('[aria-selected="true"]').textContent).toContain("Preguntas");
  });

  it("variant=line y size=sm agregan sus clases y el grupo tiene nombre accesible", async () => {
    await render(<Tabs tabs={tabs} activeTab="a" onChange={() => {}} variant="line" size="sm" ariaLabel="Secciones" />);
    const group = container.querySelector('[role="tablist"]');
    expect(group.className).toContain("module-tabs--line");
    expect(group.className).toContain("module-tabs--sm");
    expect(group.getAttribute("aria-label")).toBe("Secciones");
    expect(container.querySelector(".module-tabs-wrapper").className).toContain("module-tabs-wrapper--line");
  });

  it("avisa qué pestaña se eligió", async () => {
    const onChange = vi.fn();
    function Harness() {
      const [active, setActive] = useState("a");
      return <Tabs tabs={tabs} activeTab={active} onChange={(id) => { onChange(id); setActive(id); }} />;
    }
    await render(<Harness />);
    await click([...container.querySelectorAll('[role="tab"]')][1]);
    expect(onChange).toHaveBeenCalledWith("b");
    expect(container.querySelector('[aria-selected="true"]').textContent).toContain("Preguntas");
  });
});

describe("SlideOver: tamaño xl y franja fija", () => {
  it("el tamaño xl agrega su clase y la franja va entre el encabezado y el contenido", async () => {
    await render(<SlideOver isOpen onClose={() => {}} title="Banco" size="xl" toolbar={<span>pestañas</span>}>Cuerpo</SlideOver>);
    const panel = document.body.querySelector(".slide-over-panel");
    expect(panel.className).toContain("slide-over-panel--xl");
    const children = [...panel.children].map((item) => item.className);
    expect(children).toEqual(["slide-over-header", "slide-over-toolbar", "slide-over-body"]);
    expect(panel.querySelector(".slide-over-toolbar").textContent).toBe("pestañas");
  });

  it("sin franja no se dibuja nada extra", async () => {
    await render(<SlideOver isOpen onClose={() => {}} title="Banco">Cuerpo</SlideOver>);
    expect(document.body.querySelector(".slide-over-toolbar")).toBeNull();
  });
});
