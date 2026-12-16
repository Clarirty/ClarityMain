import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import StatusPage from "./StatusPage";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

async function mount(element) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(element));
}

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const page = <StatusPage code="404" icon={null} title="No existe" description="d" actionLabel="Volver" actionTo="/home" />;

describe("StatusPage", () => {
  // El ErrorBoundary de main.jsx está fuera del Router: antes la pantalla de error lanzaba otra
  // excepción por usar <Link> y todo quedaba en blanco.
  it("se dibuja fuera de un Router, con enlaces normales", async () => {
    await mount(page);
    expect(container.querySelector("h1").textContent).toBe("No existe");
    expect(container.querySelector("a.status-page-brand").getAttribute("href")).toBe("/");
    expect(container.querySelector("a.btn").getAttribute("href")).toBe("/home");
  });

  it("dentro de un Router también enlaza", async () => {
    await mount(<MemoryRouter>{page}</MemoryRouter>);
    expect(container.querySelector("a.btn").getAttribute("href")).toBe("/home");
  });
});
