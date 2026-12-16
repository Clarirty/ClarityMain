import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("@/lib/apiRequest", () => ({ apiRequest: (...args) => apiRequest(...args) }));

import { ToastProvider } from "@/components/feedback";
import EmailTextsForm from "./EmailTextsForm";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const DEFAULTS = { subject: "Te invitaron a {{companyName}}", heading: "Has recibido una invitación", intro: "Hola {{userName}}" };

const email = (overrides = {}) => ({
  id: "invitation",
  name: "Invitación",
  defaults: DEFAULTS,
  texts: DEFAULTS,
  customized: false,
  variables: [{ key: "userName", description: "Nombre" }, { key: "companyName", description: "Empresa" }],
  ...overrides,
});

let root;
let container;
let onSaved;

async function show(props = {}) {
  await act(async () => {
    root.render(
      <ToastProvider>
        <EmailTextsForm email={email(props.email)} onSaved={onSaved} />
      </ToastProvider>
    );
  });
}

const field = (name) => container.querySelector(`#email-text-${name}`);
const buttonByText = (text) => [...document.body.querySelectorAll("button")].find((button) => button.textContent.includes(text));
const type = (node, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(node, value);
    node.dispatchEvent(new Event("input", { bubbles: true }));
  });

beforeEach(() => {
  apiRequest.mockReset().mockResolvedValue({ id: "invitation" });
  onSaved = vi.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("EmailTextsForm: editar los textos de un correo", () => {
  it("muestra los textos vigentes y solo ofrece los campos que ese correo tiene", async () => {
    await show();
    expect(field("subject").value).toBe(DEFAULTS.subject);
    expect(field("intro").value).toBe(DEFAULTS.intro);
    expect(field("outro")).toBeNull();
  });

  it("guardar queda deshabilitado hasta que algo cambia", async () => {
    await show();
    expect(buttonByText("Guardar cambios").disabled).toBe(true);
    await type(field("subject"), "Otro asunto");
    expect(buttonByText("Guardar cambios").disabled).toBe(false);
  });

  it("guardar envía los textos y entrega el correo actualizado", async () => {
    await show();
    await type(field("heading"), "Bienvenido");
    await act(async () => buttonByText("Guardar cambios").click());
    expect(apiRequest).toHaveBeenCalledWith("/templates/invitation", { method: "PUT", body: { ...DEFAULTS, heading: "Bienvenido" } });
    expect(onSaved).toHaveBeenCalledWith({ id: "invitation" });
  });

  it("dos clics seguidos en guardar mandan una sola petición", async () => {
    let finish;
    apiRequest.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await show();
    await type(field("subject"), "Distinto");
    const save = buttonByText("Guardar cambios");
    await act(async () => {
      save.click();
      save.click();
    });
    expect(apiRequest).toHaveBeenCalledTimes(1);
    await act(async () => finish({ id: "invitation" }));
  });

  it("si el servidor rechaza el texto no avisa que guardó", async () => {
    apiRequest.mockRejectedValue(new Error("El asunto usa {{x}}, que no existe en este correo."));
    await show();
    await type(field("subject"), "Hola {{x}}");
    await act(async () => buttonByText("Guardar cambios").click());
    expect(onSaved).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("que no existe en este correo");
  });

  it("el menú de un campo inserta el dato en ese campo", async () => {
    await show();
    const menu = container.querySelector('[role="combobox"][aria-label="Insertar dato en Mensaje principal"]');
    await act(async () => menu.click());
    await act(async () => [...document.querySelectorAll('[role="option"]')].find(option => option.textContent === 'Empresa').click());
    expect(field("intro").value).toContain("{{companyName}}");
    expect(field("subject").value).toBe(DEFAULTS.subject);
  });

  it("negrita envuelve la selección y solo existe en los mensajes", async () => {
    await show();
    expect(container.querySelector('[aria-label="Negrita en Asunto"]')).toBeNull();
    const intro = field("intro");
    intro.setSelectionRange(5, 9);
    await act(async () => container.querySelector('[aria-label="Negrita en Mensaje principal"]').click());
    expect(intro.value).toBe("Hola **user**Name}}".replace("**user**Name}}", "**" + DEFAULTS.intro.slice(5, 9) + "**" + DEFAULTS.intro.slice(9)));
  });

  it("restaurar pide confirmación y solo entonces borra lo editado", async () => {
    await show({ email: { customized: true, texts: { ...DEFAULTS, subject: "Editado" } } });
    await act(async () => buttonByText("Restaurar original").click());
    expect(apiRequest).not.toHaveBeenCalled();
    const confirmButton = [...document.body.querySelectorAll("button")].find((button) => button.textContent.trim() === "Restaurar");
    await act(async () => confirmButton.click());
    expect(apiRequest).toHaveBeenCalledWith("/templates/invitation", { method: "DELETE" });
  });

  it("sin nada editado no hay nada que restaurar", async () => {
    await show();
    expect(buttonByText("Restaurar original").disabled).toBe(true);
  });
});

describe("EmailTextsForm: borrador y descartar", () => {
  it("avisa al padre del borrador y de si hay cambios", async () => {
    const onDraftChange = vi.fn();
    await act(async () => {
      root.render(<ToastProvider><EmailTextsForm email={email()} onSaved={onSaved} onDraftChange={onDraftChange} /></ToastProvider>);
    });
    expect(onDraftChange).toHaveBeenLastCalledWith(DEFAULTS, false);
    await type(field("heading"), "Nuevo");
    expect(onDraftChange).toHaveBeenLastCalledWith({ ...DEFAULTS, heading: "Nuevo" }, true);
  });

  it("cancelar avisa al padre y no llama al servidor", async () => {
    const onCancel = vi.fn();
    await act(async () => {
      root.render(<ToastProvider><EmailTextsForm email={email()} onSaved={onSaved} onCancel={onCancel} /></ToastProvider>);
    });
    await type(field("heading"), "Nuevo");
    expect(document.body.textContent).toContain("Cambios sin guardar");
    await act(async () => buttonByText("Cancelar").click());
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(apiRequest).not.toHaveBeenCalled();
  });
});
