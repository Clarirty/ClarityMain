import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ErrorBoundary from "./ErrorBoundary";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

const Boom = () => {
  throw new Error("se rompió al dibujar");
};

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("ErrorBoundary", () => {
  it("si nada falla muestra el contenido", async () => {
    await act(async () => root.render(<ErrorBoundary fallback={<p>pantalla de error</p>}><p>contenido</p></ErrorBoundary>));
    expect(container.textContent).toBe("contenido");
  });

  it("si algo revienta al dibujar muestra la pantalla de error que le pasaron, no una pantalla en blanco", async () => {
    await act(async () => root.render(<ErrorBoundary fallback={<p>pantalla de error</p>}><Boom /></ErrorBoundary>));
    expect(container.textContent).toBe("pantalla de error");
  });

  it("deja constancia del error en la consola", async () => {
    await act(async () => root.render(<ErrorBoundary fallback={<p>x</p>}><Boom /></ErrorBoundary>));
    expect(console.error).toHaveBeenCalledWith("Error no controlado en la UI:", expect.any(Error), expect.anything());
  });

  it("sin pantalla de error definida no lanza otra excepción: queda vacío", async () => {
    await act(async () => root.render(<ErrorBoundary><Boom /></ErrorBoundary>));
    expect(container.textContent).toBe("");
  });
});
