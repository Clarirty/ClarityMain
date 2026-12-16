import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({
  deactivateMembership: vi.fn(),
  deleteMembership: vi.fn(),
  deleteUserAccount: vi.fn(),
  getUser: vi.fn(),
  reactivateMembership: vi.fn(),
  updateMembershipRole: vi.fn(),
}));
vi.mock("../../services/adminService", () => service);

import { ToastProvider } from "@/components/feedback";
import UserDetailPanel from "./UserDetailPanel";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const onClose = vi.fn();
const onChanged = vi.fn();
const text = (value) => [...document.body.querySelectorAll("button")].filter((button) => button.textContent.trim() === value);

async function openDeleteConfirmation() {
  await act(async () => root.render(
    <ToastProvider>
      <UserDetailPanel userId="u1" initialUser={{ email: "ana@x.co", firstName: "Ana", lastName: "Pérez", createdAt: "2026-01-01" }} companies={[]} onClose={onClose} onChanged={onChanged} />
    </ToastProvider>
  ));
  await act(async () => text("Eliminar cuenta")[0].click());
}
// El botón de confirmar es el último con ese texto (el primero abre el diálogo).
const confirmButton = () => text("Eliminar").at(-1) ?? text("Eliminar cuenta").at(-1);

beforeEach(() => {
  service.getUser.mockReset().mockResolvedValue({ email: "ana@x.co", firstName: "Ana", memberships: [] });
  service.deleteUserAccount.mockReset().mockResolvedValue();
  onClose.mockReset();
  onChanged.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("UserDetailPanel: eliminar la cuenta", () => {
  it("confirmar borra la cuenta, avisa del cambio y cierra el panel", async () => {
    await openDeleteConfirmation();
    await act(async () => confirmButton().click());
    expect(service.deleteUserAccount).toHaveBeenCalledWith("u1");
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("dos clics seguidos en confirmar borran la cuenta una sola vez", async () => {
    let finish;
    service.deleteUserAccount.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await openDeleteConfirmation();
    const button = confirmButton();
    await act(async () => {
      button.click();
      button.click();
    });
    expect(service.deleteUserAccount).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("si falla avisa del error, no cierra el panel y deja volver a intentarlo", async () => {
    service.deleteUserAccount.mockRejectedValueOnce(new Error("No pudimos eliminar la cuenta.")).mockResolvedValueOnce();
    await openDeleteConfirmation();
    await act(async () => confirmButton().click());
    expect(document.body.textContent).toContain("No pudimos eliminar la cuenta.");
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => confirmButton().click());
    expect(service.deleteUserAccount).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
