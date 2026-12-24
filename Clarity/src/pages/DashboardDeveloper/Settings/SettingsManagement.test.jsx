import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({
  getTaxonomyItems: vi.fn(),
  saveTaxonomyItem: vi.fn(),
  deleteTaxonomyItem: vi.fn(),
  bulkDeleteTaxonomyItems: vi.fn(),
  previewTaxonomyReplacement: vi.fn(),
  applyTaxonomyReplacement: vi.fn(),
}));
vi.mock("./services/settingsService", () => service);
vi.mock("./components/EmailTemplates/EmailTemplatesManager", () => ({ default: () => null }));

import { ToastProvider } from "@/components/feedback";
import SettingsManagement from "./SettingsManagement";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SKILL = { id: "s1", skill: "Liderazgo", category: "Blandas", subcategory: "Equipos", description: "" };
let root;
let container;

beforeEach(() => {
  Object.values(service).forEach((fn) => fn.mockReset());
  service.deleteTaxonomyItem.mockResolvedValue([]);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const render = () => act(async () => root.render(<ToastProvider><SettingsManagement /></ToastProvider>));
const buttonWithText = (text) => [...document.body.querySelectorAll("button")].find((button) => button.textContent.trim() === text);

describe("SettingsManagement: taxonomía", () => {
  it('sin habilidades el botón dice "Cargar taxonomía"', async () => {
    service.getTaxonomyItems.mockResolvedValue([]);
    await render();
    expect(buttonWithText("Cargar taxonomía")).toBeDefined();
    expect(buttonWithText("Reemplazar taxonomía")).toBeUndefined();
  });

  it('con habilidades el botón dice "Importar / reemplazar" y abre el paso de elegir archivo', async () => {
    service.getTaxonomyItems.mockResolvedValue([SKILL]);
    await render();
    await act(async () => buttonWithText("Importar / reemplazar").click());
    expect(document.body.querySelector('[role="dialog"]').textContent).toContain("Elige el archivo de taxonomía");
  });

  it("eliminar una habilidad pide confirmación con su nombre y explica que solo se borra si nadie la usa", async () => {
    service.getTaxonomyItems.mockResolvedValue([SKILL]);
    await render();
    const remove = document.body.querySelector('[aria-label="Eliminar Liderazgo"]');
    await act(async () => remove.click());
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog.textContent).toContain('Se eliminará "Liderazgo" de la taxonomía');
    expect(dialog.textContent).toContain("Solo se puede eliminar si nadie la usa");
    expect(dialog.textContent).not.toContain("undefined");
    expect(service.deleteTaxonomyItem).not.toHaveBeenCalled();
    const confirmButton = [...dialog.querySelectorAll(".modal-footer button")].find((button) => button.textContent.trim() === "Eliminar habilidad");
    await act(async () => confirmButton.click());
    expect(service.deleteTaxonomyItem).toHaveBeenCalledWith("s1");
  });
});
