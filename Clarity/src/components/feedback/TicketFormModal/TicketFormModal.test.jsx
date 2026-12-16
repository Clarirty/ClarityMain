import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createTicket = vi.fn();

vi.mock("@/features/tickets/services/ticketService", () => ({
  createTicket: (...args) => createTicket(...args),
  getLmsCompanies: vi.fn(async () => []),
}));
vi.mock("@/features/courses/services/courseService", () => ({ uploadCourseImage: vi.fn() }));
vi.mock("@/auth/useAuth", () => ({ useAuth: () => ({ user: { isClarityTeam: false } }) }));

import { ToastProvider } from "@/components/feedback/Toast/ToastProvider";
import TicketFormModal from "./TicketFormModal";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;

const setValue = (field, value) =>
  act(async () => {
    const prototype = field.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });

beforeEach(async () => {
  createTicket.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <ToastProvider>
        <TicketFormModal isOpen onClose={() => {}} onSuccess={() => {}} />
      </ToastProvider>
    );
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("TicketFormModal: no crea tickets duplicados", () => {
  it('envía la captura junto al ticket en lugar de perderla al subir', async () => {
    createTicket.mockResolvedValue({});
    await setValue(document.querySelector('input'), 'No carga');
    await setValue(document.querySelector('textarea'), 'Adjunto captura');
    const input = document.querySelector('input[type="file"]');
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['imagen'], 'captura.png', { type: 'image/png' })] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(resolve => setTimeout(resolve, 10)); });
    await act(async () => document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(createTicket).toHaveBeenCalledWith(expect.objectContaining({ attachment_url: expect.stringMatching(/^data:image\/png;base64,/) }));
  });
  it("dos envíos seguidos crean un solo ticket", async () => {
    let finish;
    createTicket.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await setValue(document.querySelector("input"), "Login no responde");
    await setValue(document.querySelector("textarea"), "Detalle");
    const form = document.querySelector("form");
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(createTicket).toHaveBeenCalledTimes(1);
    await act(async () => finish({}));
  });
});
