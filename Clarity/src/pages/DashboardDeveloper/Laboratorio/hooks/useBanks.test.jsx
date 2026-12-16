import React, { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getOverview: vi.fn(), getQueue: vi.fn(), listEvents: vi.fn(), generateBanks: vi.fn(), setAutoPublish: vi.fn(),
  getBank: vi.fn(), retireBank: vi.fn(), regenerateBank: vi.fn(), flagQuestion: vi.fn(),
}));
vi.mock("../services/banksApi", () => api);

import { ToastProvider } from "@/components/feedback";
import { useBanks } from "./useBanks";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const latest = { current: null };
const banks = new Proxy({}, { get: (_target, key) => latest.current[key] });

function Probe({ companies }) {
  const value = useBanks(companies);
  useEffect(() => { latest.current = value; });
  return null;
}

let root;
const two = [{ id: "c1", name: "Andina" }, { id: "c2", name: "Textiles" }];
const one = [{ id: "c1", name: "Andina" }];

const overviewOf = (name, { pending = 0, positions = [] } = {}) => ({ company: { id: name, name }, context: { used: true }, queue: { pending, failed: 0 }, positions });
const flush = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(0); }); };
const advance = async (ms) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };

async function open(companies = two) {
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<ToastProvider><Probe companies={companies} /></ToastProvider>));
  await flush();
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.values(api).forEach(mock => mock.mockReset());
  api.getOverview.mockImplementation(async companyId => overviewOf(companyId));
  api.getQueue.mockResolvedValue({ jobs: [], counts: {} });
  api.generateBanks.mockResolvedValue({ results: [{ action: "enqueued" }] });
  api.regenerateBank.mockResolvedValue({ action: "enqueued" });
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

describe("useBanks: carga", () => {
  it("no consulta nada hasta que hay una empresa elegida", async () => {
    await open(two);
    expect(banks.companyId).toBe("");
    expect(api.getOverview).not.toHaveBeenCalled();
    expect(banks.isLoading).toBe(false);
  });

  it("con una sola empresa la elige sola y carga su planta y su cola", async () => {
    await open(one);
    expect(banks.companyId).toBe("c1");
    expect(api.getOverview).toHaveBeenCalledWith("c1");
    expect(api.getQueue).toHaveBeenCalledWith("c1");
    expect(banks.overview.company.name).toBe("c1");
    expect(banks.isLoading).toBe(false);
  });

  it("al cambiar de empresa nunca se ve la planta de la anterior", async () => {
    let finish;
    await open(two);
    await act(async () => banks.setCompanyId("c1"));
    await flush();
    expect(banks.overview.company.id).toBe("c1");

    api.getOverview.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(overviewOf("c2")); }));
    await act(async () => banks.setCompanyId("c2"));
    expect(banks.overview).toBeNull();
    expect(banks.isLoading).toBe(true);
    await act(async () => { finish(); });
    await flush();
    expect(banks.overview.company.id).toBe("c2");
  });

  it("un error se muestra con el mensaje del servidor", async () => {
    api.getOverview.mockRejectedValue(new Error("No pudimos cargar los cargos."));
    await open(one);
    expect(banks.error).toBe("No pudimos cargar los cargos.");
    expect(banks.overview).toBeNull();
    expect(banks.isLoading).toBe(false);
  });
});

describe("useBanks: refresco automático", () => {
  it("mientras haya trabajos pendientes vuelve a leer cada 6 s", async () => {
    api.getOverview.mockResolvedValue(overviewOf("c1", { pending: 2 }));
    await open(one);
    expect(api.getOverview).toHaveBeenCalledTimes(1);
    await advance(6000);
    expect(api.getOverview).toHaveBeenCalledTimes(2);
    await advance(6000);
    expect(api.getOverview).toHaveBeenCalledTimes(3);
  });

  it("en reposo espera 30 s y, al terminar el trabajo, se frena solo", async () => {
    api.getOverview.mockResolvedValueOnce(overviewOf("c1", { pending: 1 })).mockResolvedValue(overviewOf("c1", { pending: 0 }));
    await open(one);
    await advance(6000);
    expect(api.getOverview).toHaveBeenCalledTimes(2);
    await advance(6000);
    expect(api.getOverview).toHaveBeenCalledTimes(2); // ya no hay pendientes: pasó al ritmo lento
    await advance(30000);
    expect(api.getOverview).toHaveBeenCalledTimes(3);
  });

  it("no lee con la pestaña oculta", async () => {
    api.getOverview.mockResolvedValue(overviewOf("c1", { pending: 1 }));
    await open(one);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await advance(12000);
    expect(api.getOverview).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
  });
});

describe("useBanks: acciones", () => {
  const positions = [
    { positionKey: "contador", state: "none" }, { positionKey: "vendedor", state: "ready" }, { positionKey: "operario", state: "failed" },
  ];

  it("generar lo pendiente pide solo los cargos que lo necesitan y vuelve a leer", async () => {
    api.getOverview.mockResolvedValue(overviewOf("c1", { positions }));
    await open(one);
    let ok;
    await act(async () => { ok = await banks.generatePending(); });
    expect(ok).toBe(true);
    expect(api.generateBanks).toHaveBeenCalledWith("c1", ["contador", "operario"]);
    await flush();
    expect(api.getOverview).toHaveBeenCalledTimes(2);
  });

  it("dos clics seguidos piden la generación una sola vez", async () => {
    api.getOverview.mockResolvedValue(overviewOf("c1", { positions }));
    let finish;
    api.generateBanks.mockImplementation(() => new Promise(resolve => { finish = () => resolve({ results: [] }); }));
    await open(one);
    await act(async () => { banks.generatePending(); banks.generatePending(); });
    expect(api.generateBanks).toHaveBeenCalledTimes(1);
    expect(banks.busy).toBe(true);
    await act(async () => { finish(); });
    expect(banks.busy).toBe(false);
  });

  it("si el servidor falla devuelve false y no vuelve a leer", async () => {
    await open(one);
    api.retireBank.mockRejectedValue(new Error("Ese banco ya estaba retirado."));
    const callsBefore = api.getOverview.mock.calls.length;
    let ok;
    await act(async () => { ok = await banks.retire("b1", "Motivo válido"); });
    expect(ok).toBe(false);
    expect(api.getOverview.mock.calls.length).toBe(callsBefore);
  });

  it("retirar, regenerar, marcar y pausar mandan lo que corresponde", async () => {
    api.retireBank.mockResolvedValue({}); api.flagQuestion.mockResolvedValue({}); api.setAutoPublish.mockResolvedValue({});
    await open(one);
    await act(async () => { await banks.retire("b1", "Motivo uno"); });
    expect(api.retireBank).toHaveBeenCalledWith("b1", "Motivo uno");
    await act(async () => { await banks.regenerate("b2", "Motivo dos"); });
    expect(api.regenerateBank).toHaveBeenCalledWith("b2", "Motivo dos");
    await act(async () => { await banks.flag("q1", "Motivo tres"); });
    expect(api.flagQuestion).toHaveBeenCalledWith("q1", "Motivo tres");
    await act(async () => { await banks.setAutoPublish(false, "Revisar"); });
    expect(api.setAutoPublish).toHaveBeenCalledWith("c1", { enabled: false, reason: "Revisar" });
  });
});

describe("useBanks: detalle de un banco", () => {
  it("abre el banco pedido, muestra su error si falla y se limpia al cerrar", async () => {
    api.getBank.mockResolvedValueOnce({ id: "b1", positionName: "Contador" });
    await open(one);
    await act(async () => banks.openDetail("b1"));
    await flush();
    expect(api.getBank).toHaveBeenCalledWith("b1");
    expect(banks.detail.positionName).toBe("Contador");

    api.getBank.mockRejectedValueOnce(new Error("No encontramos ese banco."));
    await act(async () => banks.openDetail("b2"));
    await flush();
    expect(banks.detail).toBeNull();
    expect(banks.detailError).toBe("No encontramos ese banco.");

    await act(async () => banks.closeDetail());
    expect(banks.detailId).toBeNull();
  });
});
