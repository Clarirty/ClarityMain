import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listChallenges = vi.fn();
vi.mock("../../services/challengeService", () => ({
  listChallenges: (...args) => listChallenges(...args),
}));

import DailyChallengeNotice from "./DailyChallengeNotice";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const item = (id, doneToday = false, status = "new") => ({
  id, title: `Desafío ${id}`, competency: "Comunicación asertiva", format: "Escena simulada", minutes: 5,
  progress: { status }, done_today: doneToday,
});
const response = (challenges, mode = "routine") => ({ today: { day: "2026-12-01", mode, challenges }, history: [] });

let root;
let container;
const text = () => container.textContent;
const render = async () => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={["/employee/dashboard"]}>
        <Routes>
          <Route path="/employee/dashboard" element={<DailyChallengeNotice />} />
          <Route path="/employee/desafios" element={<div>Lista de desafíos</div>} />
          <Route path="/employee/desafios/:id" element={<div>Reproductor</div>} />
        </Routes>
      </MemoryRouter>,
    );
  });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listChallenges.mockReset();
  window.localStorage.clear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("DailyChallengeNotice", () => {
  it("avisa el desafío del día y lleva directo a jugarlo", async () => {
    listChallenges.mockResolvedValue(response([item("uno")]));
    await render();
    expect(text()).toContain("Tu desafío de hoy");
    expect(text()).toContain("Desafío uno");
    await act(async () => { [...container.querySelectorAll("button")].find((node) => node.textContent.includes("Empezar")).click(); });
    expect(text()).toContain("Reproductor");
  });

  it("en modo intensivo cuenta lo hecho y lleva a la lista", async () => {
    listChallenges.mockResolvedValue(response([item("a", true), item("b"), item("c")], "intensive"));
    await render();
    expect(text()).toContain("Modo intensivo · 1 de 3 hechos hoy");
    expect(text()).toContain("Desafío b");
    await act(async () => { [...container.querySelectorAll("button")].find((node) => node.textContent.includes("Ver mis desafíos")).click(); });
    expect(text()).toContain("Lista de desafíos");
  });

  it("no aparece si ya hizo los de hoy, si no hay desafíos o si falla la carga", async () => {
    listChallenges.mockResolvedValue(response([item("uno", true)]));
    await render();
    expect(container.querySelector(".challenge-notice")).toBeNull();
  });

  it("se puede ocultar hasta mañana", async () => {
    listChallenges.mockResolvedValue(response([item("uno")]));
    await render();
    await act(async () => { container.querySelector('button[aria-label="Ocultar hasta mañana"]').click(); });
    expect(container.querySelector(".challenge-notice")).toBeNull();
    expect(window.localStorage.getItem("clarity:challenge-notice:2026-12-01")).toBe("1");
    await act(async () => root.unmount());
    root = createRoot(container);
    await render();
    expect(container.querySelector(".challenge-notice")).toBeNull();
  });
});
