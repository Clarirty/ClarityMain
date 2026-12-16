import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("@/lib/apiRequest", () => ({ apiRequest: (...args) => apiRequest(...args) }));

import { ToastProvider } from "@/components/feedback";
import EmailTemplatesManager from "./EmailTemplatesManager";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const build = (id, name, extra = {}) => {
  const texts = { subject: `Asunto ${id}`, heading: `Título ${id}`, intro: `Mensaje ${id}` };
  return { id, name, summary: "Resumen", trigger: "t", recipient: "r", from: "f", subject: texts.subject, defaults: texts, texts, customized: false, variables: [{ key: "userName", description: "Nombre" }], warnings: [], html: "<p>x</p>", ...extra };
};
const SHARED = "Falta RESEND_API_KEY";

let root;
let container;
const buttonByText = (text) => [...document.body.querySelectorAll("button")].find((button) => button.textContent.includes(text));
const type = (node, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(node, value);
    node.dispatchEvent(new Event("input", { bubbles: true }));
  });

async function show(list) {
  apiRequest.mockImplementation(async (path) => (path === "/templates" ? list : { subject: "Vista", html: "<p>borrador</p>" }));
  await act(async () => root.render(<ToastProvider><EmailTemplatesManager /></ToastProvider>));
}

const edit = () => act(async () => buttonByText("Editar textos").click());

beforeEach(() => {
  apiRequest.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("EmailTemplatesManager", () => {
  it("un aviso que se repite en todos los correos sale una vez arriba y no marca cada correo", async () => {
    await show([build("a", "Correo A", { warnings: [SHARED] }), build("b", "Correo B", { warnings: [SHARED, "Falta X"] })]);
    expect(document.body.textContent.split(SHARED).length - 1).toBe(1);
    expect(document.body.textContent.split("Revisar").length - 1).toBe(1);
  });

  it("cambiar de correo con texto sin guardar pide confirmación y se puede cancelar", async () => {
    await show([build("a", "Correo A"), build("b", "Correo B")]);
    await edit();
    await type(document.querySelector("#email-text-heading"), "Cambiado");
    await act(async () => buttonByText("Correo B").click());
    expect(document.body.textContent).toContain("Tienes cambios sin guardar");
    await act(async () => buttonByText("Cancelar").click());
    expect(document.querySelector("#email-text-heading").value).toBe("Cambiado");
  });

  it("sin cambios cambia de correo directo", async () => {
    await show([build("a", "Correo A"), build("b", "Correo B")]);
    await act(async () => buttonByText("Correo B").click());
    expect(document.body.textContent).toContain("Se envía automáticamente");
    await edit();
    expect(document.querySelector("#email-text-heading").value).toBe("Título b");
  });

  it("la prueba de envío lleva el borrador cuando hay cambios", async () => {
    await show([build("a", "Correo A")]);
    await edit();
    await type(document.querySelector("#email-text-heading"), "Cambiado");
    await act(async () => buttonByText("Ver vista previa").click());
    const input = document.querySelector("#email-test-address");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "x@y.co");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => buttonByText("Enviar prueba").click());
    const call = apiRequest.mock.calls.find(([path]) => path === "/templates/test");
    expect(call[1].body).toMatchObject({ email: "x@y.co", templateId: "a", texts: { heading: "Cambiado" } });
  });

  it("abre solo con la vista previa; guardar esconde el editor", async () => {
    await show([build("a", "Correo A")]);
    expect(document.querySelector("#email-text-heading")).toBeNull();
    expect(document.querySelector("iframe")).not.toBeNull();
    await edit();
    expect(document.querySelector("#email-text-heading")).not.toBeNull();
    expect(document.querySelector("iframe")).toBeNull();
    await act(async () => buttonByText("Ver vista previa").click());
    expect(document.querySelector("iframe")).not.toBeNull();
    await type(document.querySelector("#email-text-heading"), "Otro");
    apiRequest.mockImplementation(async () => build("a", "Correo A", { texts: { subject: "Asunto a", heading: "Otro", intro: "Mensaje a" } }));
    await act(async () => buttonByText("Guardar cambios").click());
    expect(document.querySelector("#email-text-heading")).toBeNull();
  });

  it("el envío de prueba está también en el modo editar, sin la vista previa", async () => {
    await show([build("a", "Correo A")]);
    await edit();
    expect(document.querySelector("iframe")).toBeNull();
    expect(document.querySelector("#email-test-address")).not.toBeNull();
  });
});
