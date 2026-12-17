import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./pages/Home/Home", () => ({ default: () => <main>Portada</main> }));
vi.mock("./components", () => ({ Navbar: () => <nav />, ScrollToTop: () => null }));
import LandingApp from "./LandingApp";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("LandingApp", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    document.body.className = "";
    window.history.pushState({}, "", "/");
  });

  it("usa el tema claro en <body> mientras está montada, y lo quita al salir", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<LandingApp />));
    expect(document.body.classList.contains("theme-light")).toBe(true);
    await act(async () => root.unmount());
    expect(document.body.classList.contains("theme-light")).toBe(false);
  });

  it("cualquier otra dirección vuelve a la portada", async () => {
    window.history.pushState({}, "", "/login");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<LandingApp />));
    expect(window.location.pathname).toBe("/");
    expect(container.textContent).toContain("Portada");
    await act(async () => root.unmount());
  });
});
