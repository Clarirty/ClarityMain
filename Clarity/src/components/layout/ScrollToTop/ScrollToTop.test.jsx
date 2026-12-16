import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ScrollToTop from "./ScrollToTop";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const TOP = { top: 0, left: 0, behavior: "instant" };
let root;
let container;
let scrollTo;
let scrollIntoView;

beforeEach(() => {
  scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const show = (path = "/") => {
  window.history.pushState({}, "", path);
  return act(async () => root.render(
    <BrowserRouter>
      <ScrollToTop />
      <Link to="/otra">ir a otra</Link>
      <Link to="/otra#seccion">ir a una sección</Link>
      <Link to={{ hash: "#aqui" }}>ir a un ancla de esta página</Link>
      <Routes>
        <Route path="/" element={<p id="aqui">inicio</p>} />
        <Route path="/otra" element={<section id="seccion">otra</section>} />
      </Routes>
    </BrowserRouter>
  ));
};
const click = (text) => act(async () => [...container.querySelectorAll("a")].find((link) => link.textContent === text).click());

describe("ScrollToTop", () => {
  it("al cargar y al cambiar de ruta vuelve arriba, sin desplazamiento animado", async () => {
    await show();
    expect(scrollTo).toHaveBeenLastCalledWith(TOP);
    scrollTo.mockClear();
    await click("ir a otra");
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenLastCalledWith(TOP);
  });

  it("si la dirección trae un ancla va a esa sección y no al inicio", async () => {
    await show();
    scrollTo.mockClear();
    await click("ir a una sección");
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "instant" });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("un ancla que no existe cae al inicio de la página", async () => {
    await show("/otra#no-existe");
    expect(scrollTo).toHaveBeenLastCalledWith(TOP);
  });

  it("un ancla de la misma página no se toca: la resuelve el navegador con su desplazamiento suave", async () => {
    await show();
    scrollTo.mockClear();
    scrollIntoView.mockClear();
    await click("ir a un ancla de esta página");
    expect(scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
