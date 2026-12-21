import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ user: null, logout: vi.fn() }));
vi.mock("@/auth/useAuth", () => ({ useAuth: () => auth }));

import AcceptInviteSuccess from "./AcceptInviteSuccess";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
beforeEach(() => { auth.user = null; auth.logout.mockReset(); container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
const show = () => act(async () => root.render(<MemoryRouter initialEntries={["/accept-invite/success?company=Acme"]}><AcceptInviteSuccess /></MemoryRouter>));

describe("invitación aceptada (VIS-10)", () => {
  it("sin otra sesión ofrece iniciar sesión", async () => {
    await show();
    expect(container.querySelector("a[href='/login']")).not.toBeNull();
  });

  it("con otra sesión abierta avisa y deja cerrarla para entrar con la cuenta invitada", async () => {
    auth.user = { email: "dev@clarity.co" };
    await show();
    expect(container.textContent).toContain("dev@clarity.co");
    expect(container.querySelector("a[href='/login']")).toBeNull();
    const button = [...container.querySelectorAll("button")].find((b) => b.textContent.includes("Cerrar esa sesión"));
    await act(async () => button.click());
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
