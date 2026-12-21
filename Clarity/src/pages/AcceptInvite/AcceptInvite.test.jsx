import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const apiFetch = vi.fn();
vi.mock("@/lib/apiClient", () => ({ apiFetch: (...args) => apiFetch(...args) }));

const { default: AcceptInvite } = await import("./AcceptInvite");

const reply = (status, body) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => body });
const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
const TOKEN = "abcdefghijklmnopqrstuvwxyz012345";
const pending = { status: "pending", email: "ana@x.co", companyName: "Acme", authorizationUrl: "https://google.test" };

let root;
let container;
async function open(search = "") {
  await act(async () => { root.render(<MemoryRouter initialEntries={[`/accept-invite?token=${TOKEN}${search}`]}><AcceptInvite /></MemoryRouter>); });
  await flush();
}

beforeEach(() => {
  apiFetch.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); });

describe("AcceptInvite", () => {
  it("un error del servidor o un 429 no se muestra como 'invitación no válida': avisa y deja reintentar", async () => {
    apiFetch.mockImplementationOnce(() => reply(429, { error: "Demasiadas solicitudes" }));
    await open();
    expect(container.textContent).toContain("No pudimos abrir la invitación");
    expect(container.textContent).not.toContain("No encontramos esta invitación");

    apiFetch.mockImplementationOnce(() => reply(200, pending));
    await act(async () => { [...container.querySelectorAll("button")].find((b) => b.textContent.includes("Reintentar")).click(); });
    await flush();
    expect(container.textContent).toContain("Te invitaron a Acme");
  });

  it("una invitación que de verdad no existe sigue diciéndolo", async () => {
    apiFetch.mockImplementationOnce(() => reply(200, { status: "not_found" }));
    await open();
    expect(container.textContent).toContain("No encontramos esta invitación");
  });

  it.each([
    ["cancelled", /Cancelaste el inicio de sesión/],
    ["oauth_failed", /No pudimos iniciar tu sesión con Google/],
  ])("el error '%s' de Google se explica con su propio mensaje", async (code, message) => {
    apiFetch.mockImplementationOnce(() => reply(200, pending));
    await open(`&error=${code}`);
    expect(container.textContent).toMatch(message);
    expect(container.textContent).not.toContain("No pudimos activar tu acceso");
  });
});
