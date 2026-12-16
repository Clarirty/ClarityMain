import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RetentionWarningDialog } from "./RetentionWarningDialog";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root;
let container;
const onDownload = vi.fn();
const downloadButton = () => [...document.body.querySelectorAll("button")].find((button) => /Descargar informe|Informe descargado/.test(button.textContent));

async function render() {
  await act(async () => root.render(<RetentionWarningDialog oldest={{ id: "v1", version: 1 }} info={{}} keepCount={3} isSaving={false} onDownload={onDownload} onConfirm={vi.fn()} onCancel={vi.fn()} />));
}

beforeEach(() => {
  onDownload.mockReset().mockResolvedValue(true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("RetentionWarningDialog: descargar el informe", () => {
  it("descarga el informe de la versión que se va a borrar y lo marca como descargado", async () => {
    await render();
    await act(async () => downloadButton().click());
    expect(onDownload).toHaveBeenCalledWith("v1");
    expect(downloadButton().textContent).toContain("Informe descargado");
  });

  it("dos clics seguidos piden el informe una sola vez", async () => {
    let finish;
    onDownload.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await render();
    const button = downloadButton();
    await act(async () => {
      button.click();
      button.click();
    });
    expect(onDownload).toHaveBeenCalledTimes(1);
    await act(async () => finish(true));
  });

  it("si la descarga falla el botón vuelve a estar disponible (antes se quedaba cargando)", async () => {
    onDownload.mockRejectedValueOnce(new Error("sin red")).mockResolvedValueOnce(true);
    await render();
    await act(async () => downloadButton().click());
    expect(downloadButton().disabled).toBe(false);
    expect(downloadButton().textContent).toContain("Descargar informe");
    await act(async () => downloadButton().click());
    expect(onDownload).toHaveBeenCalledTimes(2);
  });
});
