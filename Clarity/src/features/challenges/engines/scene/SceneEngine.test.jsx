import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SceneMain } from "./SceneEngine";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/**
 * La conversación se revela como un chat real: "escribiendo…" un segundo y los mensajes uno a uno. Aquí se simula
 * un navegador con animaciones (matchMedia sin "reducir movimiento") y se avanza el reloj a mano.
 */

const coach = { tone: "ok", label: "Asertivo", text: "Bien dicho." };
const step0 = { step: 0, who: "Andrés", message: "¿Te paso los datos mañana?", options: [{ id: "a", text: "Opción A" }, { id: "b", text: "Opción B" }] };
const step1 = { step: 1, who: "Marcela", message: "¿Qué pasó con el informe?", options: [{ id: "a", text: "Respuesta 1" }, { id: "b", text: "Respuesta 2" }] };
const base = { channel: "Chat del equipo", participants: "Andrés y Marcela", note: null, steps_total: 2, target_label: "Asertivo", target_count: 0, result: null };
const fresh = { ...base, transcript: [], current: step0 };
const afterFirst = {
  ...base, target_count: 1, current: step1,
  transcript: [{ step: 0, who: "Andrés", message: step0.message, answer: "Opción B", reply: "Tienes razón.", coach }],
};

let root;
let container;
const text = () => container.textContent;
const render = async (view, props = {}) => {
  await act(async () => {
    root.render(<SceneMain view={view} busy={false} onAnswer={() => {}} onRestart={() => {}} onExit={() => {}} {...props} />);
  });
};
const advance = async (ms) => { await act(async () => { vi.advanceTimersByTime(ms); }); };

beforeEach(() => {
  vi.useFakeTimers();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  delete window.matchMedia;
  vi.useRealTimers();
});

describe("SceneMain · transiciones", () => {
  it("una escena nueva empieza con el personaje escribiendo y las opciones llegan después del mensaje", async () => {
    await render(fresh);
    expect(container.querySelector(".typing-dots")).not.toBeNull();
    expect(text()).not.toContain(step0.message);
    expect(text()).not.toContain("Opción A");

    await advance(1500);
    expect(text()).toContain(step0.message);
    expect(container.querySelector(".typing-dots")).toBeNull();
    expect(text()).toContain("Opción A");
  });

  it("tras responder: tu mensaje al instante, la reacción tras escribir, el comentario y el siguiente mensaje, uno a uno", async () => {
    const onAnswer = vi.fn();
    await render(fresh, { onAnswer });
    await advance(1500);

    await act(async () => { container.querySelectorAll(".scene-option")[1].click(); });
    expect(onAnswer).toHaveBeenCalledWith({ step: 0, option: "b" });
    expect(text()).toContain("Opción B"); // se ve de inmediato, mientras el servidor corrige
    expect(container.querySelector(".scene-options")).toBeNull();

    await render(afterFirst, { onAnswer });
    expect(container.querySelector(".typing-dots")).not.toBeNull();
    expect(text()).not.toContain("Tienes razón.");

    await advance(1000);
    expect(text()).toContain("Tienes razón.");
    expect(text()).not.toContain("Bien dicho.");

    await advance(650);
    expect(text()).toContain("Bien dicho.");
    expect(text()).not.toContain(step1.message);

    await advance(1400);
    expect(text()).toContain(step1.message);
    expect(text()).toContain("Respuesta 1");
    // La respuesta de la persona aparece una sola vez (sin duplicarse al llegar la del servidor).
    expect(text().split("Opción B").length - 1).toBe(1);
  });

  it("una escena que ya iba se muestra completa al abrirla, sin esperas", async () => {
    await render(afterFirst);
    expect(text()).toContain("Tienes razón.");
    expect(text()).toContain(step1.message);
    expect(text()).toContain("Respuesta 1");
  });

  it("los números del teclado eligen la respuesta", async () => {
    const onAnswer = vi.fn();
    await render(afterFirst, { onAnswer });
    await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "2" })); });
    expect(onAnswer).toHaveBeenCalledWith({ step: 1, option: "b" });
  });
});
