import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({ revokeInvitation: vi.fn() }));
vi.mock("../../services/adminService", () => service);

import { ToastProvider } from "@/components/feedback";
import PendingInvitationsSection from "./PendingInvitationsSection";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const INVITATION = { id: "inv_1", email: "persona@cliente.test", status: "pending", expiresAt: "2026-12-20T00:00:00Z" };
let root;
let container;
let onChanged;

beforeEach(async () => {
  service.revokeInvitation.mockReset().mockResolvedValue({});
  onChanged = vi.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<ToastProvider><PendingInvitationsSection organizationId="org_1" invitations={[INVITATION]} onChanged={onChanged} /></ToastProvider>));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const openRevoke = async () => {
  await act(async () => container.querySelector('[aria-label="Acciones para la invitación de persona@cliente.test"]').click());
  const item = [...document.body.querySelectorAll('[role="menuitem"]')].find((node) => node.textContent.includes("Revocar invitación"));
  await act(async () => item.click());
};
const dialogButton = (text) => [...document.body.querySelectorAll(".modal-footer button")].find((button) => button.textContent.trim() === text);

describe("PendingInvitationsSection: revocar pide confirmación", () => {
  it("no revoca hasta confirmar", async () => {
    await openRevoke();
    expect(service.revokeInvitation).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("persona@cliente.test dejará de funcionar");
    await act(async () => dialogButton("Revocar").click());
    expect(service.revokeInvitation).toHaveBeenCalledWith("org_1", "inv_1");
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("cancelar no revoca nada", async () => {
    await openRevoke();
    await act(async () => dialogButton("Cancelar").click());
    expect(service.revokeInvitation).not.toHaveBeenCalled();
  });
});
