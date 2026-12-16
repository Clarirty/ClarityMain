import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POLL_ACTIVE_MS, POLL_IDLE_MS, startPolling } from "./polling";

const advance = async (ms) => { await vi.advanceTimersByTimeAsync(ms); };

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("startPolling", () => {
  it("lee enseguida y vuelve a leer seguido mientras haya trabajo en marcha", async () => {
    const load = vi.fn(async () => true);
    const stop = startPolling(load);
    await advance(0);
    expect(load).toHaveBeenCalledTimes(1);
    await advance(POLL_ACTIVE_MS);
    expect(load).toHaveBeenCalledTimes(2);
    await advance(POLL_ACTIVE_MS);
    expect(load).toHaveBeenCalledTimes(3);
    stop();
  });

  it("sin trabajo en marcha espera el ritmo lento, y vuelve al rápido si aparece trabajo", async () => {
    const answers = [false, false, true];
    const load = vi.fn(async () => answers.shift() ?? true);
    const stop = startPolling(load);
    await advance(0);
    await advance(POLL_ACTIVE_MS);
    expect(load).toHaveBeenCalledTimes(1); // todavía en reposo
    await advance(POLL_IDLE_MS - POLL_ACTIVE_MS);
    expect(load).toHaveBeenCalledTimes(2);
    await advance(POLL_IDLE_MS);
    expect(load).toHaveBeenCalledTimes(3); // esa lectura encontró trabajo
    await advance(POLL_ACTIVE_MS);
    expect(load).toHaveBeenCalledTimes(4);
    stop();
  });

  it("si la lectura falla, sigue vivo en reposo", async () => {
    const load = vi.fn(async () => { throw new Error("sin red"); });
    const stop = startPolling(load);
    await advance(0);
    await advance(POLL_ACTIVE_MS);
    expect(load).toHaveBeenCalledTimes(1);
    await advance(POLL_IDLE_MS);
    expect(load).toHaveBeenCalledTimes(2);
    stop();
  });

  it("con la pestaña oculta no lee, solo vuelve a mirar más tarde", async () => {
    const load = vi.fn(async () => true);
    const stop = startPolling(load);
    await advance(0);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await advance(POLL_ACTIVE_MS * 3);
    expect(load).toHaveBeenCalledTimes(1);
    visibility.mockReturnValue("visible");
    await advance(POLL_IDLE_MS);
    expect(load.mock.calls.length).toBeGreaterThan(1);
    stop();
  });

  it("al detenerlo no programa más lecturas y avisa a la lectura en curso que ya no importa", async () => {
    let seenCancelled;
    let finish;
    const load = vi.fn((isCancelled) => new Promise((resolve) => { finish = () => { seenCancelled = isCancelled(); resolve(true); }; }));
    const stop = startPolling(load);
    stop();
    finish();
    await advance(POLL_ACTIVE_MS * 3);
    expect(seenCancelled).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
