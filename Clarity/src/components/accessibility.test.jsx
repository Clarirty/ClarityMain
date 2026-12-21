/* global process -- las hojas de estilo se leen desde la raíz del proyecto en la prueba (Node). */
import React, { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import Textarea from "./form/Textarea/Textarea";
import Input from "./form/Input/Input";
import Sidebar from "./layout/Sidebar/Sidebar";
import { ToastProvider } from "./feedback/Toast/ToastProvider";
import { useToast } from "./feedback/Toast/useToast";
import WorkersAuditTable from "../pages/DashboardAdmin/Dashboard/report/WorkersAuditTable";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// En jsdom `import.meta.url` no es un archivo: las hojas de estilo se leen desde la raíz del proyecto.
const readSrc = (path) => readFileSync(join(process.cwd(), "src", path), "utf8");

let root;
let container;
beforeEach(() => { container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container); });
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); delete window.matchMedia; });
const show = (node) => act(async () => root.render(node));

describe("campos de texto (DIS-02)", () => {
  it("Textarea sin id propio asocia su etiqueta al campo y enlaza el error", async () => {
    await show(<Textarea label="Motivo" error="Es obligatorio" />);
    const field = container.querySelector("textarea");
    const label = container.querySelector("label");
    expect(field.id).toBeTruthy();
    expect(label.getAttribute("for")).toBe(field.id);
    expect(field.getAttribute("aria-invalid")).toBe("true");
    const message = container.querySelector(".input-error");
    expect(field.getAttribute("aria-describedby")).toBe(message.id);
  });

  it("los errores de validación se anuncian (role=alert) y la ayuda no", async () => {
    await show(<><Input label="Nombre" error="Falta el nombre" /><Textarea label="Notas" helperText="Opcional" /></>);
    expect(container.querySelector(".input-error").getAttribute("role")).toBe("alert");
    expect(container.querySelector(".input-helper").getAttribute("role")).toBeNull();
  });
});

describe("avisos (DIS-04)", () => {
  function Probe() {
    const toast = useToast();
    useEffect(() => { toast.error("No se pudo guardar"); toast.success("Guardado"); }, [toast]);
    return null;
  }

  it("la región es anunciable, el error es alert y el botón de cerrar tiene nombre", async () => {
    await show(<ToastProvider><Probe /></ToastProvider>);
    expect(container.querySelector(".toast-container").getAttribute("aria-live")).toBe("polite");
    expect(container.querySelector(".toast--error").getAttribute("role")).toBe("alert");
    expect(container.querySelector(".toast--success").getAttribute("role")).toBe("status");
    const close = container.querySelector(".toast-close");
    expect(close.getAttribute("aria-label")).toBe("Cerrar aviso");
    expect(close.getAttribute("type")).toBe("button");
    expect(container.querySelector(".toast-icon").getAttribute("aria-hidden")).toBe("true");
  });
});

describe("menú lateral (DIS-03)", () => {
  const items = [{ id: "a", label: "Inicio", path: "/a", icon: null }];
  const render = (props) => show(<MemoryRouter><Sidebar menuItems={items} userData={{}} {...props} /></MemoryRouter>);

  it("la navegación tiene nombre y el fondo es un botón accesible", async () => {
    await render({ collapsed: true, onToggleCollapse: () => {} });
    expect(container.querySelector("nav").getAttribute("aria-label")).toBe("Menú principal");
    const backdrop = container.querySelector(".sidebar-backdrop");
    expect(backdrop.tagName).toBe("BUTTON");
    expect(backdrop.getAttribute("aria-label")).toBe("Cerrar menú");
    expect(container.querySelector("aside").id).toBe("app-sidebar");
  });

  it("en pantalla angosta Escape cierra el cajón abierto", async () => {
    window.matchMedia = () => ({ matches: true });
    const onToggle = vi.fn();
    await render({ collapsed: true, onToggleCollapse: onToggle });
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("en escritorio Escape no hace nada", async () => {
    window.matchMedia = () => ({ matches: false });
    const onToggle = vi.fn();
    await render({ collapsed: true, onToggleCollapse: onToggle });
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("el cajón cerrado sale del orden de Tab (visibility: hidden) en la franja móvil", () => {
    const css = readSrc("components/layout/Sidebar/Sidebar.css");
    const mobile = css.slice(css.indexOf("@media (max-width: 1024px)"));
    expect(mobile).toMatch(/\.sidebar\s*\{[^}]*visibility:\s*hidden/);
    expect(mobile).toMatch(/\.sidebar--collapsed\s*\{[^}]*visibility:\s*visible/);
  });
});

describe("tabla de auditoría (DIS-05)", () => {
  const person = { id: "p1", name: "Ana", email: "a@x.co", cargo: "Analista", overall: 80, pending: false, change: null, versionsCount: 1, gapsCount: 0, needsAttention: false, courses: { completed: 1, active: 0, overdue: 0 } };

  it("la fila se enfoca y se abre con Enter o Espacio, sin duplicar el botón «Auditar»", async () => {
    const onSelect = vi.fn();
    await show(<WorkersAuditTable people={[person]} onSelectPerson={onSelect} />);
    const row = container.querySelector("tr.mr-audit-row");
    expect(row.getAttribute("tabindex")).toBe("0");
    await act(async () => row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    await act(async () => row.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })));
    expect(onSelect).toHaveBeenCalledTimes(2);
    onSelect.mockClear();
    const inspect = container.querySelector(".mr-audit-inspect");
    await act(async () => inspect.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(onSelect).not.toHaveBeenCalled(); // el Enter del botón lo maneja el propio botón (click)
  });
});

describe("contraste del texto atenuado (DIS-06)", () => {
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

  it("--clr-text-muted-light llega a 4.5:1 sobre blanco y sobre el fondo azulado de la app", () => {
    const tokens = readSrc("styles/tokens.css");
    const color = tokens.match(/--clr-text-muted-light:\s*(#[0-9a-f]{6})/i)[1];
    expect(ratio(color, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(ratio(color, "#f4f7ff")).toBeGreaterThanOrEqual(4.5);
  });

  it("el informe de gestión ya no usa #a3afc0 (2.2:1) como color de texto", () => {
    const css = readSrc("pages/DashboardAdmin/Dashboard/report/report.css");
    expect(css.toLowerCase()).not.toContain("#a3afc0");
  });
});

describe("foco visible (DIS-07)", () => {
  it("la opción de respuesta del cuestionario dibuja su foco", () => {
    const css = readSrc("features/courses/components/CourseViewer/subcomponents/QuizPlayer.css");
    expect(css).toMatch(/\.quiz-option-card:focus-visible/);
  });
});
