import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({
  getTickets: vi.fn(),
  getTicketById: vi.fn(),
  deleteTicket: vi.fn(),
}));
vi.mock("./services/ticketService", () => service);
vi.mock("@/auth/useAuth", () => ({ useAuth: () => ({ user: { id: "u_team", role: "Developer" } }) }));
vi.mock("@/components/feedback/TicketFormModal/TicketFormModal", () => ({ default: () => null }));

import { ToastProvider } from "@/components/feedback";
import TicketsManagement from "./TicketsManagement";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const ticket = (id, title, extra = {}) => ({
  id,
  title,
  ticket_number: Number(id.replace(/\D/g, "")),
  description: "d",
  status: "pending",
  priority: "high",
  category: "technical",
  created_at: "2026-05-04T14:30:00Z",
  companies: { name: "Acme" },
  users: { full_name: "Ana Pérez" },
  ticket_activity: [],
  ...extra,
});

let root;
let container;

const flush = () => act(async () => {});
const pill = (label) => [...container.querySelectorAll(".filter-pill")].find((el) => el.textContent.trim() === label);
const cards = () => [...container.querySelectorAll(".sidebar-ticket-item")];
const search = (value) =>
  act(async () => {
    const input = container.querySelector("input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

async function render() {
  await act(async () => root.render(<ToastProvider><TicketsManagement /></ToastProvider>));
  await flush();
}

beforeEach(() => {
  service.getTickets.mockReset();
  service.getTicketById.mockReset().mockImplementation((id) => Promise.resolve(ticket(id, `Detalle ${id}`)));
  service.deleteTicket.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("TicketsManagement", () => {
  it("lista los tickets, abre el primero y la búsqueda también encuentra por referencia", async () => {
    service.getTickets.mockResolvedValue([ticket("t1", "Login falla"), ticket("t2", "Reporte vacío")]);
    await render();

    expect(cards()).toHaveLength(2);
    expect(service.getTicketById).toHaveBeenCalledWith("t1");

    await search("#TCK-0002");
    expect(cards().map((card) => card.textContent)).toEqual([expect.stringContaining("Reporte vacío")]);
  });

  it("las tarjetas de la lista se abren con teclado", async () => {
    service.getTickets.mockResolvedValue([ticket("t1", "Login falla"), ticket("t2", "Reporte vacío")]);
    await render();

    const second = cards()[1];
    expect(second.getAttribute("role")).toBe("button");
    await act(async () => second.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(service.getTicketById).toHaveBeenCalledWith("t2");
  });

  it("una respuesta lenta de un filtro anterior no pisa la lista del filtro actual", async () => {
    let resolveSlow;
    service.getTickets
      .mockImplementationOnce(() => new Promise((resolve) => { resolveSlow = resolve; }))
      .mockResolvedValueOnce([ticket("t9", "En progreso real", { status: "in_progress" })]);

    await render();
    await act(async () => pill("En progreso").click());
    await flush();
    expect(cards().map((card) => card.textContent)).toEqual([expect.stringContaining("En progreso real")]);

    await act(async () => resolveSlow([ticket("t1", "Pendiente viejo")]));
    expect(cards().map((card) => card.textContent)).toEqual([expect.stringContaining("En progreso real")]);
  });

  it("si falla la carga avisa al usuario", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    service.getTickets.mockRejectedValue(new Error("sin red"));
    await render();

    expect(document.body.textContent).toContain("No pudimos cargar los tickets");
    spy.mockRestore();
  });

  it("no muestra el encabezado de soporte técnico sobre la barra de filtros", async () => {
    service.getTickets.mockResolvedValue([]);
    await render();

    expect(container.textContent).not.toContain("Soporte técnico");
    expect(container.textContent).not.toContain("Gestión de tickets");
    expect(container.textContent).not.toContain("Monitorea y resuelve los tickets de la plataforma.");
  });
});
