import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/feedback";
import CreateCompanyDialog from "./CreateCompanyDialog";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const create = vi.fn();
const onCreated = vi.fn();

const type = (input, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const buttonByText = (text) => [...document.body.querySelectorAll("button")].find((button) => button.textContent.trim() === text);

// Abre el diálogo y llena nombre y correo.
async function fillForm() {
  await act(async () => root.render(<ToastProvider><CreateCompanyDialog create={create} onCreated={onCreated} /></ToastProvider>));
  await act(async () => buttonByText("Nueva empresa")?.click() ?? [...document.body.querySelectorAll("button")][0].click());
  const inputs = document.body.querySelectorAll("form input");
  await type(inputs[0], "Empresa Uno");
  await type(inputs[1], "María Pérez");
  await type(inputs[2], "jefe@empresa.com");
  return document.body.querySelector("form");
}

beforeEach(() => {
  create.mockReset().mockResolvedValue({ accessGranted: true });
  onCreated.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("CreateCompanyDialog: un solo envío", () => {
  it("guarda con el nombre y el correo escritos y avisa a quien lo abrió", async () => {
    const form = await fillForm();
    await act(async () => form.requestSubmit());
    expect(create).toHaveBeenCalledWith({ name: "Empresa Uno", adminName: "María Pérez", adminEmail: "jefe@empresa.com" });
    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  it("dos envíos seguidos (doble clic o Enter repetido) crean una sola vez", async () => {
    let finish;
    create.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const form = await fillForm();
    await act(async () => {
      form.requestSubmit();
      form.requestSubmit();
    });
    expect(create).toHaveBeenCalledTimes(1);
    await act(async () => finish({ accessGranted: true }));
    expect(onCreated).toHaveBeenCalledTimes(1);
  });

  it("si el servidor rechaza el envío muestra el error y deja volver a intentarlo", async () => {
    create.mockRejectedValueOnce(Object.assign(new Error("Ese correo ya existe."), { fieldErrors: {} })).mockResolvedValueOnce({ accessGranted: true });
    const form = await fillForm();
    await act(async () => form.requestSubmit());
    expect(document.body.textContent).toContain("Ese correo ya existe.");
    expect(onCreated).not.toHaveBeenCalled();
    await act(async () => form.requestSubmit());
    expect(create).toHaveBeenCalledTimes(2);
    expect(onCreated).toHaveBeenCalledTimes(1);
  });
});
