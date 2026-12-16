import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import LegalPage from "./LegalPage";
import SiteFooter from "../SiteFooter/SiteFooter";
import { PRIVACY } from "@/pages/Legal/privacyContent";
import { TERMS } from "@/pages/Legal/termsContent";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const render = (node) => act(async () => root.render(<MemoryRouter>{node}</MemoryRouter>));

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("LegalPage", () => {
  const sections = [
    { title: "Primero", body: ["Un párrafo.", ["Uno", "Dos"]] },
    { title: "Segundo", body: ["Otro párrafo."] },
  ];

  it("dibuja el título, la fecha, un párrafo por texto y una lista por arreglo", async () => {
    await render(<LegalPage title="Documento" intro="Resumen" updatedAt="1 de enero de 2027" sections={sections} />);
    expect(container.querySelector("h1").textContent).toBe("Documento");
    expect(container.textContent).toContain("Última actualización: 1 de enero de 2027");
    expect(container.querySelectorAll(".legal-page__text")).toHaveLength(2);
    expect([...container.querySelectorAll(".legal-page__list li")].map((li) => li.textContent)).toEqual(["Uno", "Dos"]);
  });

  it("el índice tiene un enlace por apartado y cada enlace llega a su apartado", async () => {
    await render(<LegalPage title="Documento" sections={sections} />);
    const links = [...container.querySelectorAll(".legal-page__toc a")];
    expect(links.map((link) => link.textContent)).toEqual(["Primero", "Segundo"]);
    for (const link of links) expect(container.querySelector(link.getAttribute("href"))).not.toBeNull();
  });

  it("sin fecha no muestra la línea de actualización", async () => {
    await render(<LegalPage title="Documento" sections={sections} />);
    expect(container.textContent).not.toContain("Última actualización");
  });
});

describe("textos legales", () => {
  it.each([["privacidad", PRIVACY], ["términos", TERMS]])("el borrador de %s tiene título, fecha y apartados con texto", (_name, document) => {
    expect(document.title && document.updatedAt).toBeTruthy();
    expect(document.sections.length).toBeGreaterThan(5);
    for (const section of document.sections) {
      expect(section.title).toBeTruthy();
      expect(section.body.length).toBeGreaterThan(0);
    }
  });

  it("remiten al correo de contacto real", () => {
    expect(JSON.stringify([PRIVACY, TERMS])).toContain("admin@claritylearning.co");
  });

  it("los apartados no repiten título (el título es la llave de cada uno)", () => {
    for (const { sections } of [PRIVACY, TERMS]) expect(new Set(sections.map((section) => section.title)).size).toBe(sections.length);
  });
});

describe("SiteFooter", () => {
  it("enlaza a la política de privacidad y a los términos", async () => {
    await render(<SiteFooter />);
    const hrefs = [...container.querySelectorAll(".site-footer a")].map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual(expect.arrayContaining(["/privacidad", "/terminos", "mailto:admin@claritylearning.co"]));
  });
});
