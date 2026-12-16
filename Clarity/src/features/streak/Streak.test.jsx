import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getStreak = vi.fn();
vi.mock("./services/streakService", async (importOriginal) => ({
  ...(await importOriginal()),
  getStreak: (...args) => getStreak(...args),
}));

import { StreakProvider } from "./StreakProvider";
import StreakBadge from "./components/StreakBadge";
import { notifyPractice } from "./services/streakService";
import { streakMessage } from "./streakText";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const DAYS = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"];
const week = (doneDays = []) => ["L", "M", "X", "J", "V", "S", "D"].map((label, index) => ({
  day: DAYS[index], label, done: doneDays.includes(index), today: index === 1, future: index > 1,
}));
const streak = (fields) => ({ today: "2026-12-01", practiced_today: false, current: 0, longest: 0, at_risk: false, week: week(), last_day: null, ...fields });

let root;
let container;
const render = async () => {
  await act(async () => {
    root.render(<StreakProvider><StreakBadge /></StreakProvider>);
  });
};
const flush = async () => { await act(async () => { await Promise.resolve(); }); };

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  getStreak.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("racha", () => {
  it("los mensajes dicen qué hacer según la racha", () => {
    expect(streakMessage(streak({ current: 0 }))).toContain("encender tu racha");
    expect(streakMessage(streak({ current: 4, at_risk: true }))).toBe("Practica hoy para no perder tu racha de 4 días.");
    expect(streakMessage(streak({ current: 1, practiced_today: true }))).toContain("¡Encendiste tu racha!");
    expect(streakMessage(streak({ current: 5, practiced_today: true }))).toContain("llegar a 6 días");
  });

  it("la llamita muestra los días y, al hacer clic, la semana", async () => {
    getStreak.mockResolvedValue(streak({ current: 3, at_risk: true, longest: 7, week: week([0]) }));
    await render();
    await flush();
    const badge = container.querySelector(".streak-badge__button");
    expect(badge.textContent).toContain("3");
    expect(badge.className).toContain("streak-badge__button--risk");

    await act(async () => { badge.click(); });
    expect(container.textContent).toContain("3 días de racha");
    expect(container.textContent).toContain("Mejor racha: 7 días");
    expect(container.querySelectorAll(".streak-week__day")).toHaveLength(7);
  });

  it("si la racha no carga, no se muestra nada (el panel sigue igual)", async () => {
    getStreak.mockRejectedValue(new Error("caído"));
    await render();
    await flush();
    expect(container.querySelector(".streak-badge")).toBeNull();
  });

  it("al practicar por primera vez en el día aparece la celebración; la segunda vez ya no", async () => {
    getStreak.mockResolvedValueOnce(streak({ current: 2, at_risk: true, week: week([0]) }));
    await render();
    await flush();

    getStreak.mockResolvedValueOnce(streak({ current: 3, practiced_today: true, week: week([0, 1]) }));
    await act(async () => { notifyPractice(); });
    await flush();
    const dialog = document.body.querySelector(".streak-celebration [role='dialog']");
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("¡3 días de racha!");
    expect(container.querySelector(".streak-badge__button").className).toContain("streak-badge__button--lit");

    await act(async () => { [...dialog.querySelectorAll("button")].find((item) => item.textContent.includes("Seguir")).click(); });
    expect(document.body.querySelector(".streak-celebration")).toBeNull();

    getStreak.mockResolvedValueOnce(streak({ current: 3, practiced_today: true, week: week([0, 1]) }));
    await act(async () => { notifyPractice(); });
    await flush();
    expect(document.body.querySelector(".streak-celebration")).toBeNull();
  });
});
