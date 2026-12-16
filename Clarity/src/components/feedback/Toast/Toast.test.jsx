import React, { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "./ToastProvider";
import { useToast } from "./useToast";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
// Último valor del hook, copiado desde un efecto (no se reasignan variables durante el render).
const latest = { current: null };
const toast = new Proxy({}, { get: (_target, key) => latest.current[key] });

function Probe() {
  const value = useToast();
  useEffect(() => {
    latest.current = value;
  });
  return null;
}

async function mount() {
  container = document.createElement("div");
  root = createRoot(container);
  await act(async () => {
    root.render(
      <ToastProvider>
        <Probe />
      </ToastProvider>
    );
  });
}

const messages = () => [...container.querySelectorAll(".toast-message")].map((node) => node.textContent);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(async () => {
  await act(async () => root?.unmount());
  vi.useRealTimers();
});

describe("ToastProvider", () => {
  it("muestra un aviso con su tipo y lo quita solo al cumplirse el tiempo", async () => {
    await mount();
    await act(async () => toast.success("Guardado", 1000));

    expect(messages()).toEqual(["Guardado"]);
    expect(container.querySelector(".toast--success")).not.toBeNull();

    await act(async () => vi.advanceTimersByTime(999));
    expect(messages()).toEqual(["Guardado"]);
    await act(async () => vi.advanceTimersByTime(2));
    expect(messages()).toEqual([]);
  });

  it("cada tipo usa su propio estilo", async () => {
    await mount();
    await act(async () => {
      toast.error("e");
      toast.info("i");
      toast.warning("w");
    });
    for (const type of ["error", "info", "warning"]) {
      expect(container.querySelector(`.toast--${type}`)).not.toBeNull();
    }
  });

  it("el botón de cerrar quita el aviso antes de tiempo", async () => {
    await mount();
    await act(async () => toast.info("Cerrame"));
    await act(async () => container.querySelector(".toast-close").click());
    expect(messages()).toEqual([]);
  });

  it("varios avisos conviven y se quitan por separado", async () => {
    await mount();
    await act(async () => toast.info("corto", 1000));
    await act(async () => vi.advanceTimersByTime(5));
    await act(async () => toast.info("largo", 5000));
    expect(messages()).toEqual(["corto", "largo"]);

    await act(async () => vi.advanceTimersByTime(1000));
    expect(messages()).toEqual(["largo"]);
  });

  it("el objeto devuelto por useToast no cambia entre renders (evita bucles en los efectos que lo usan)", async () => {
    await mount();
    const first = latest.current;
    await act(async () => toast.info("otro render"));
    expect(latest.current).toBe(first);
  });

  it("useToast fuera del proveedor lanza un error claro", () => {
    expect(() => {
      const holder = document.createElement("div");
      const orphanRoot = createRoot(holder);
      act(() => orphanRoot.render(<Probe />));
    }).toThrow(/ToastProvider/);
  });
});
