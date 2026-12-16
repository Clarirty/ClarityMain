import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("@/lib/apiRequest", () => ({ apiRequest: (...args) => apiRequest(...args) }));

import { ApiError } from "@/lib/apiClient";
import AccessRequestForm from "../components/AccessRequestForm/AccessRequestForm";
import { useAccessRequestForm } from "./useAccessRequestForm";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
let form;
// Muestra el estado del hook a la prueba en cada render.
const Probe = ({ onRender }) => { onRender(useAccessRequestForm()); return null; };

const fill = (values) => act(async () => Object.entries(values).forEach(([field, value]) => form.setField(field, value)));
const next = () => act(async () => { await form.next(); });
const COMPLETE = { name: "Ana", role: "RRHH", email: "ana@empresa.co", company: "ACME", size: "1 a 50", consent: true };

/** Llena todo y avanza hasta enviar desde el último paso. */
async function submitComplete() {
  await fill(COMPLETE);
  await next();
  await next();
  await next();
}

beforeEach(async () => {
  apiRequest.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<Probe onRender={(value) => { form = value; }} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("useAccessRequestForm", () => {
  it("no avanza con datos faltantes y solo muestra los errores del paso intentado", async () => {
    await next();
    expect(form.step).toBe(0);
    expect(Object.keys(form.errors).sort()).toEqual(["email", "name", "role"]);
  });

  it("envía los datos del formulario (sin cargo a evaluar) a la ruta pública", async () => {
    apiRequest.mockResolvedValue({ ok: true });
    await submitComplete();
    expect(form.status).toBe("sent");
    const [path, { method, body }] = apiRequest.mock.calls[0];
    expect([path, method]).toEqual(["/access-requests", "POST"]);
    expect(body).toMatchObject({ ...COMPLETE, website: "" });
    expect(body).not.toHaveProperty("targetRole");
  });

  it("si el servidor rechaza un campo, vuelve a su paso con el mensaje del servidor y lo borra al corregir", async () => {
    apiRequest.mockRejectedValue(new ApiError("Revise la información", { status: 400, fieldErrors: { email: "Escriba un correo válido." } }));
    await submitComplete();
    expect(form.step).toBe(0);
    expect(form.status).toBe("idle");
    expect(form.errors.email).toBe("Escriba un correo válido.");
    await fill({ email: "ana@otra.co" });
    expect(form.errors.email).toBeUndefined();
  });

  it("muestra el mensaje del servidor cuando hay demasiadas solicitudes y uno general en otros fallos", async () => {
    apiRequest.mockRejectedValueOnce(new ApiError("Recibimos varias solicitudes seguidas. Intente de nuevo en un rato.", { status: 429 }));
    await submitComplete();
    expect(form.status).toBe("error");
    expect(form.sendError).toMatch(/varias solicitudes seguidas/);

    apiRequest.mockRejectedValueOnce(new ApiError("Error interno", { status: 500 }));
    await next();
    expect(form.sendError).toBe("No pudimos enviar la solicitud. Intente de nuevo en unos minutos.");
  });
});

describe("AccessRequestForm", () => {
  it("el campo trampa existe pero queda fuera del teclado y de los lectores de pantalla", async () => {
    await act(async () => root.render(<AccessRequestForm />));
    const trap = container.querySelector('input[name="website"]');
    expect(trap.tabIndex).toBe(-1);
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
