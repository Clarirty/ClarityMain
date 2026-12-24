import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listChallenges = vi.fn();
vi.mock("@/features/challenges/services/challengeService", () => ({
  listChallenges: (...args) => listChallenges(...args),
}));
vi.mock("@/features/challenges/components/ChallengePlayer/ChallengePlayer", () => ({
  default: ({ challengeId }) => <div>Jugando {challengeId}</div>,
}));

import Desafios from "./Desafios";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const challenge = (id, { status = "new", best = null, doneToday = false } = {}) => ({
  id, title: `Desafío ${id}`, competency: "Comunicación asertiva", format: "Escena simulada", level: "Medio", minutes: 5, summary: "Resumen",
  progress: { status, runs: status === "completed" ? 1 : 0, first_score: best, best_score: best, completed_at: null },
  done_today: doneToday,
});
const today = (challenges, overrides = {}) => ({
  day: "2026-12-01", mode: "routine", per_day: 1, failed_exams: 0, latest_score: null, threshold: 70,
  practice_competencies: [], challenges, ...overrides,
});

let root;
let container;
const text = () => container.textContent;
const render = async (path = "/employee/desafios") => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/employee/desafios" element={<Desafios />} />
          <Route path="/employee/desafios/:challengeId" element={<Desafios />} />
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
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Desafíos (trabajador)", () => {
  it("en rutina muestra el desafío del día y debajo los anteriores", async () => {
    listChallenges.mockResolvedValue({
      today: today([challenge("hoy")]),
      history: [challenge("ayer", { status: "completed", best: 90 }), challenge("medias", { status: "in_progress" })],
    });
    await render();
    expect(text()).toContain("Tu desafío de hoy");
    expect(text()).toContain("Cada día te toca un desafío al azar");
    expect(text()).toContain("Tus desafíos anteriores");
    expect(text()).toContain("Completado");
    expect(text()).toContain("mejor puntaje 90");
    expect(container.querySelector('button[aria-label="Continuar: Desafío medias"]')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Repasar: Desafío ayer"]')).not.toBeNull();
  });

  it("en modo intensivo explica por qué y cuántos lleva hoy", async () => {
    listChallenges.mockResolvedValue({
      today: today([challenge("a", { status: "completed", best: 100, doneToday: true }), challenge("b"), challenge("c")], { mode: "intensive", per_day: 3, failed_exams: 2, latest_score: 52 }),
      history: [],
    });
    await render();
    expect(text()).toContain("Tus desafíos de hoy");
    expect(text()).toContain("Modo intensivo");
    expect(text()).toContain("quedó en 52 de 70 dos veces: hoy te tocan 3");
    expect(text()).toContain("Llevas 1 de 3");
    expect(text()).toContain("Hecho hoy");
    expect(text()).toContain("mejor puntaje 100");
  });

  it("en modo intensivo con menos desafíos publicados de los que le tocan lo dice en una línea, sin tarjetas vacías", async () => {
    listChallenges.mockResolvedValue({
      today: today([challenge("solo")], { mode: "intensive", per_day: 3, failed_exams: 2, latest_score: 22 }),
      history: [],
    });
    await render();
    expect(text()).toContain("hoy te tocan 3");
    expect(text()).toContain("Por ahora te queda 1 sin hacer; los otros llegarán cuando se publiquen más.");
    expect(text()).toContain("Llevas 0 de 1");
    expect(text()).not.toContain("Próximamente");
    expect(container.querySelectorAll(".desafio-card")).toHaveLength(1);
    // Uno solo ocupa el ancho, con la portada al lado.
    expect(container.querySelector(".desafios-today .desafio-card")).not.toBeNull();
  });

  it("en modo intensivo sin faltantes no avisa de nada pendiente", async () => {
    listChallenges.mockResolvedValue({
      today: today([challenge("a"), challenge("b"), challenge("c")], { mode: "intensive", per_day: 3, failed_exams: 2, latest_score: 40 }),
      history: [],
    });
    await render();
    expect(text()).not.toContain("Por ahora");
    expect(container.querySelectorAll(".desafios-today__list .desafio-card")).toHaveLength(3);
  });

  it("la racha va arriba, grande, y abre su calendario", async () => {
    const { StreakContext } = await import("@/features/streak/streakContext");
    const streak = { today: "2026-12-03", current: 3, longest: 5, practiced_today: false, days: ["2026-12-01", "2026-12-02"], gold_days: ["2026-12-02"], week: ["L", "M", "X", "J", "V", "S", "D"].map((label, index) => ({ day: `d${index}`, label, done: index < 2, today: index === 2, future: index > 2 })) };
    listChallenges.mockResolvedValue({ today: today([challenge("uno")]), history: [] });
    await act(async () => {
      root.render(
        <StreakContext.Provider value={streak}>
          <MemoryRouter initialEntries={["/employee/desafios"]}>
            <Routes><Route path="/employee/desafios" element={<Desafios />} /></Routes>
          </MemoryRouter>
        </StreakContext.Provider>,
      );
    });
    const panel = container.querySelector(".desafios-streak .streak-panel");
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain("3 días de racha");
    expect(panel.textContent).toContain("Mejor racha: 5 días");
    expect(container.querySelectorAll(".streak-panel")).toHaveLength(1);
    const button = [...panel.querySelectorAll("button")].find((node) => node.textContent === "Ver calendario");
    await act(async () => { button.click(); });
    const calendar = document.querySelector(".streak-calendar");
    expect(calendar.textContent).toContain("Diciembre de 2026");
    expect(calendar.textContent).toContain("2 días con práctica · 1 dorado");
    expect(document.querySelectorAll(".streak-calendar__cell.is-gold")).toHaveLength(1);
    const overview = document.querySelector(".streak-overview");
    expect(overview.firstElementChild.className).toBe("streak-overview__stats");
    expect([...overview.querySelectorAll(".streak-overview__stats > div")].map((item) => item.textContent)).toEqual(["Mejor racha5 días", "Días con práctica2", "Días dorados1"]);
    expect(overview.lastElementChild.className).toBe("streak-overview__how");
  });

  it("en rutina el desafío del día ocupa el ancho", async () => {
    listChallenges.mockResolvedValue({ today: today([challenge("uno")]), history: [] });
    await render();
    expect(container.querySelector(".desafios-today .desafio-card")).not.toBeNull();
  });

  it("abrir un desafío lleva a su dirección y muestra el reproductor", async () => {
    listChallenges.mockResolvedValue({ today: today([challenge("uno")]), history: [] });
    await render();
    await act(async () => { container.querySelector('button[aria-label="Empezar: Desafío uno"]').click(); });
    expect(text()).toContain("Jugando uno");
  });

  it("si ya hizo todos los publicados lo dice y deja los anteriores para repasar", async () => {
    listChallenges.mockResolvedValue({ today: today([]), history: [challenge("ayer", { status: "completed", best: 90 })] });
    await render();
    expect(text()).toContain("Ya hiciste todos los desafíos publicados para ti.");
    expect(text()).not.toContain("Tu desafío de hoy");
    expect(container.querySelector('button[aria-label="Repasar: Desafío ayer"]')).not.toBeNull();
  });

  it("sin desafíos publicados muestra que pronto habrá", async () => {
    listChallenges.mockResolvedValue({ today: today([]), history: [] });
    await render();
    expect(text()).toContain("Pronto tendrás desafíos aquí");
  });
});
