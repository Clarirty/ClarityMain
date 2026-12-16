import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getTicketById = vi.fn();
const addActivity = vi.fn();
const updateStatus = vi.fn();
vi.mock("@/features/tickets/services/ticketService", () => ({
  getTicketById: (...args) => getTicketById(...args),
  addActivity: (...args) => addActivity(...args),
  updateStatus: (...args) => updateStatus(...args),
}));
// El mapeo ya tiene sus propias pruebas: aquí la "respuesta del servidor" ya llega mapeada.
vi.mock("@/features/tickets/utils/ticketMapper", () => ({ mapTicketData: (data) => data }));
vi.mock("@/auth/useAuth", () => ({ useAuth: () => ({ user: { id: "u_admin" } }) }));

import { ToastProvider } from "@/components/feedback";
import TicketDetailPanel from "./TicketDetailPanel";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const make = (statusKey = "in_progress", status = "En progreso") => ({
  id: "t5", reference: "#TCK-0005", title: "TEST IMG", description: "TEST", statusKey, status, statusVariant: "info",
  priority: "Media", categoryLabel: "Soporte", user_id: "u_admin", userName: "Anna Perez", company: "Claro",
  createdLabel: "30 de nov, 11:28 a. m.", activity: [],
});

let root;
let container;
let onChanged;
const panel = () => document.querySelector(".ticket-detail-panel");
const button = (text) => [...document.querySelectorAll(".ticket-detail-panel button")].find((node) => node.textContent.trim() === text);
const textarea = () => document.querySelector(".ticket-detail-panel__box textarea");
const type = (value) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(textarea(), value);
  textarea().dispatchEvent(new Event("input", { bubbles: true }));
});
const show = async (ticket) => {
  getTicketById.mockResolvedValue(ticket);
  await act(async () => {
    root.render(<ToastProvider><TicketDetailPanel ticketId="t5" onClose={() => {}} onChanged={onChanged} /></ToastProvider>);
  });
};

beforeEach(() => {
  getTicketById.mockReset();
  addActivity.mockReset().mockResolvedValue({});
  updateStatus.mockReset().mockResolvedValue({});
  onChanged = vi.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Soporte del administrador: la solicitud como chat", () => {
  it("arriba el estado y cerrar; en medio la conversación; abajo la caja de mensaje", async () => {
    await show(make());
    const parts = [...panel().children].map((node) => node.className);
    expect(parts).toEqual(["ticket-detail-panel__bar", "ticket-detail-panel__thread", "ticket-detail-panel__composer"]);
    expect(panel().querySelector(".ticket-detail-panel__bar").textContent).toContain("En progreso");
    expect(button("Cerrar solicitud")).toBeTruthy();
    expect(panel().querySelector(".ticket-thread__opening").textContent).toContain("Túabriste la solicitud");
    expect(document.querySelector(".slide-over-body").classList.contains("ticket-detail-panel__body")).toBe(true);
  });

  it("envía con el botón y con Ctrl + Enter, sin enviar mensajes vacíos", async () => {
    await show(make());
    expect(button("Enviar").disabled).toBe(true);
    await type("Ya probé y sigue igual");
    await act(async () => { button("Enviar").click(); });
    expect(addActivity).toHaveBeenCalledWith("t5", "Ya probé y sigue igual");
    expect(onChanged).toHaveBeenCalled();

    await type("Otro dato");
    await act(async () => { textarea().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true })); });
    expect(addActivity).toHaveBeenLastCalledWith("t5", "Otro dato");
  });

  it("si el equipo la marcó como completada, ofrece cerrarla o escribir para reabrirla", async () => {
    await show(make("resolved", "Completada"));
    expect(panel().querySelector(".ticket-detail-panel__resolved").textContent).toContain("El equipo marcó esta solicitud como completada");
    expect(button("Enviar y reabrir")).toBeTruthy();
    expect(panel().querySelector(".ticket-detail-panel__bar").textContent).not.toContain("Cerrar solicitud");
  });

  it("cerrada: sin caja de mensaje", async () => {
    await show(make("closed", "Cerrado"));
    expect(textarea()).toBeNull();
    expect(panel().textContent).toContain("Esta solicitud está cerrada.");
    expect(button("Cerrar solicitud")).toBeUndefined();
  });
});
