import React, { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useInFlight } from "./useInFlight";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;

// Último valor del hook, copiado desde un efecto (no se reasignan variables durante el render).
const current = { value: null };
const latest = new Proxy({}, { get: (_, prop) => current.value[prop] });

function Probe() {
  const value = useInFlight();
  useEffect(() => {
    current.value = value;
  });
  return null;
}

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

beforeEach(async () => {
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe />));
});
afterEach(async () => act(async () => root.unmount()));

describe("useInFlight", () => {
  it("ignora una segunda llamada mientras la primera sigue en curso, aunque sea en el mismo instante", async () => {
    const gate = deferred();
    let calls = 0;
    const action = () => { calls += 1; return gate.promise; };
    let first;
    let second;
    await act(async () => {
      first = latest.run(action);
      second = latest.run(action);
    });
    expect(calls).toBe(1);
    expect(latest.busy).toBe(true);
    await act(async () => gate.resolve("listo"));
    expect(await first).toBe("listo");
    expect(await second).toBeUndefined();
    expect(latest.busy).toBe(false);
  });

  it("permite volver a ejecutar cuando termina, también si falló", async () => {
    let calls = 0;
    await act(async () => { await latest.run(async () => { calls += 1; throw new Error("boom"); }).catch(() => {}); });
    await act(async () => { await latest.run(async () => { calls += 1; }); });
    expect(calls).toBe(2);
    expect(latest.busy).toBe(false);
  });

  it("la clave permite acciones distintas en paralelo pero no repetir la misma", async () => {
    const gate = deferred();
    let calls = 0;
    const action = () => { calls += 1; return gate.promise; };
    await act(async () => {
      latest.run(action, "a");
      latest.run(action, "b");
      latest.run(action, "a");
    });
    expect(calls).toBe(2);
    expect(latest.isBusy("a")).toBe(true);
    expect(latest.isBusy("c")).toBe(false);
    await act(async () => gate.resolve());
  });
});
