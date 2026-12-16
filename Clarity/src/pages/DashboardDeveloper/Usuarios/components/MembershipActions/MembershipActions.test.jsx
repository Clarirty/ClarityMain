import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/feedback";
import MembershipActions from "./MembershipActions";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const onDelete = vi.fn();

const buttonByText = (text) => [...document.body.querySelectorAll("button, [role='menuitem']")].find((node) => node.textContent.trim() === text);

async function openDeleteConfirmation() {
  await act(async () => root.render(<ToastProvider><MembershipActions status="active" membershipId="m1" onDeactivate={vi.fn()} onReactivate={vi.fn()} onDelete={onDelete} /></ToastProvider>));
  await act(async () => document.body.querySelector('[aria-label="Acciones de acceso"]').click());
  await act(async () => buttonByText("Eliminar").click());
}

beforeEach(() => {
  onDelete.mockReset().mockResolvedValue();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("MembershipActions: confirmar una acción", () => {
  it("la acción confirmada se ejecuta con el id de la membresía", async () => {
    await openDeleteConfirmation();
    const confirm = [...document.body.querySelectorAll("button")].filter((button) => button.textContent.trim() === "Eliminar").at(-1);
    await act(async () => confirm.click());
    expect(onDelete).toHaveBeenCalledWith("m1");
  });

  it("dos clics seguidos en confirmar eliminan una sola vez", async () => {
    let finish;
    onDelete.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await openDeleteConfirmation();
    const confirm = [...document.body.querySelectorAll("button")].filter((button) => button.textContent.trim() === "Eliminar").at(-1);
    await act(async () => {
      confirm.click();
      confirm.click();
    });
    expect(onDelete).toHaveBeenCalledTimes(1);
    await act(async () => finish());
  });

  it("si falla avisa del error y no cierra la confirmación", async () => {
    onDelete.mockRejectedValue(new Error("No se pudo eliminar."));
    await openDeleteConfirmation();
    const confirm = [...document.body.querySelectorAll("button")].filter((button) => button.textContent.trim() === "Eliminar").at(-1);
    await act(async () => confirm.click());
    expect(document.body.textContent).toContain("No se pudo eliminar.");
    expect([...document.body.querySelectorAll("button")].some((button) => button.textContent.trim() === "Eliminar")).toBe(true);
  });
});
