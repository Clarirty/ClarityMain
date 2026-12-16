import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const addActivity = vi.fn();
const updateStatus = vi.fn();

vi.mock("../../services/ticketService", () => ({
  addActivity: (...args) => addActivity(...args),
  updateStatus: (...args) => updateStatus(...args),
}));
vi.mock("@/auth/useAuth", () => ({ useAuth: () => ({ user: { id: "u_team" } }) }));

import { ToastProvider } from "@/components/feedback";
import TicketDetails from "./TicketDetails";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const make = (statusKey = "pending") => ({
  id: "t1",
  reference: "#TCK-0001",
  title: "Login no responde",
  description: "Descripción",
  statusKey,
  priority: "Alta",
  categoryLabel: "Soporte",
  userName: "Ana Pérez",
  company: "Cliente SA",
  createdLabel: "1 de may",
  activity: [],
});

let root;
let container;
let onUpdate;

async function show(ticket) {
  await act(async () => {
    root.render(
      <ToastProvider>
        <TicketDetails ticket={ticket} onUpdate={onUpdate} />
      </ToastProvider>
    );
  });
}

const type = (textarea, value) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(textarea, value);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  });
const buttonByText = (text) => [...container.querySelectorAll("button")].find((button) => button.textContent.includes(text));
const reply = () => container.querySelector("#ticket-reply");

beforeEach(() => {
  addActivity.mockReset().mockResolvedValue({});
  updateStatus.mockReset().mockResolvedValue({});
  onUpdate = vi.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("TicketDetails: detalle y respuesta del equipo", () => {
  it('la captura empieza cerrada y se amplía en un visor emergente que se cierra con Escape o la X', async () => {
    const src = 'data:image/png;base64,AAAA';
    await show({ ...make(), attachment_url: src });
    const viewerImage = () => document.querySelector('.ticket-attachment-viewer img');
    expect(container.querySelector('.ticket-attachment img')).toBeNull();
    expect(viewerImage()).toBeNull();

    await act(async () => buttonByText('Ver imagen').click());
    expect(viewerImage().getAttribute('src')).toBe(src);
    expect(container.contains(viewerImage())).toBe(false);
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(viewerImage()).toBeNull();

    await act(async () => buttonByText('Ver imagen').click());
    await act(async () => document.querySelector('[aria-label="Cerrar imagen"]').click());
    expect(viewerImage()).toBeNull();
  });
  it("el chat abre con la solicitud y todo su contexto: quién, empresa, categoría, prioridad, fecha y descripción", async () => {
    await show({ ...make(), user_id: "u_client", priorityColor: "var(--red-500)" });
    const opening = container.querySelector(".ticket-thread__opening");
    expect(opening).not.toBeNull();
    expect(container.querySelector(".ticket-thread").firstElementChild).toBe(opening);
    expect(opening.classList.contains("is-mine")).toBe(false);
    const text = opening.textContent;
    expect(text).toContain("Ana Pérez");
    expect(text).toContain("abrió la solicitud");
    expect(text).toContain("1 de may");
    expect(text).toContain("Login no responde");
    expect(text).toContain("Descripción");
    expect(text).toContain("Cliente SA");
    expect(text).toContain("Soporte");
    expect(text).toContain("Prioridad alta");
    expect(opening.querySelector(".ticket-attachment-button")).toBeNull();
    expect(container.textContent).toContain("Aún no hay respuestas.");
  });

  it("la captura se abre con el botoncito del primer mensaje y los comentarios siguen debajo", async () => {
    await show({
      ...make(),
      attachment_url: "data:image/png;base64,AAAA",
      activity: [{ id: "a1", type: "message", content: "Ya lo revisamos", userId: "u_team", userName: "Equipo", isTeam: true, when: "2 de may" }],
    });
    const opening = container.querySelector(".ticket-thread__opening");
    expect(opening.querySelector(".ticket-attachment-button").textContent).toContain("Ver imagen");
    const messages = [...container.querySelectorAll(".ticket-thread > li")];
    expect(messages[0]).toBe(opening);
    expect(messages[1].textContent).toContain("Ya lo revisamos");
    expect(messages[1].classList.contains("is-mine")).toBe(true);
    expect(container.textContent).not.toContain("Aún no hay respuestas.");
  });

  it("si quien mira abrió la solicitud, el primer mensaje es suyo", async () => {
    await show({ ...make(), user_id: "u_team" });
    const opening = container.querySelector(".ticket-thread__opening");
    expect(opening.classList.contains("is-mine")).toBe(true);
    expect(opening.textContent).toContain("Túabriste la solicitud");
  });

  it("sin ticket seleccionado pide elegir uno", async () => {
    await show(null);
    expect(container.textContent).toContain("Selecciona un ticket");
  });

  it("un ticket cerrado muestra el aviso y no ofrece responder", async () => {
    await show(make("closed"));
    expect(container.textContent).toContain("Este ticket está cerrado");
    expect(reply()).toBeNull();
  });

  it("los botones de enviar solo se habilitan cuando hay mensaje", async () => {
    await show(make());
    expect(buttonByText("Enviar respuesta").disabled).toBe(true);
    await type(reply(), "Ya lo estamos revisando");
    expect(buttonByText("Enviar respuesta").disabled).toBe(false);
  });

  it("enviar la respuesta guarda el mensaje, limpia el cuadro y avisa para recargar", async () => {
    await show(make());
    await type(reply(), "  Ya lo estamos revisando  ");
    await act(async () => buttonByText("Enviar respuesta").click());
    expect(addActivity).toHaveBeenCalledWith("t1", "Ya lo estamos revisando");
    expect(updateStatus).not.toHaveBeenCalled();
    expect(reply().value).toBe("");
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it("'Enviar y marcar completado' responde y deja el ticket resuelto", async () => {
    await show(make());
    await type(reply(), "Listo, corregido");
    await act(async () => buttonByText("Enviar y marcar completado").click());
    expect(addActivity).toHaveBeenCalledWith("t1", "Listo, corregido");
    expect(updateStatus).toHaveBeenCalledWith("t1", "resolved");
  });

  it("dos clics seguidos en enviar mandan una sola respuesta", async () => {
    let finish;
    addActivity.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await show(make());
    await type(reply(), "Una sola vez");
    const send = buttonByText("Enviar respuesta");
    await act(async () => {
      send.click();
      send.click();
    });
    expect(addActivity).toHaveBeenCalledTimes(1);
    await act(async () => finish({}));
  });
});
