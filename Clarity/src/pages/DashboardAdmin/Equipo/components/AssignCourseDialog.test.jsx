import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("@/lib/apiRequest", () => ({ apiRequest: (...args) => apiRequest(...args) }));

import AssignCourseDialog from "./AssignCourseDialog";
import { dateInDays, describeAssignment, endOfLocalDay, tomorrowText } from "../assignmentSummary";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const people = [
  { id: "u1", name: "Ana Pérez", email: "ana@x.co", cargo: "Contadora" },
  { id: "u2", name: "Luis Gómez", email: "luis@x.co", cargo: "Vendedor" },
];
// Excel trae plazo (30 días); Liderazgo no tiene plazo.
const courses = [{ id: "c1", title: "Excel básico", dueDays: 30 }, { id: "c2", title: "Liderazgo", dueDays: null }];

let root;
let container;
let onAssigned;
let onClose;

const mountDialog = async ({ initialUserIds = [], catalog } = {}) => {
  apiRequest.mockImplementation(async (path, options) => {
    if (path === "/company-profile/assignable-courses") return catalog ?? { courses };
    if (path === "/company-profile/assignments") return { summary: { assigned: options.body.userIds.length }, results: [] };
    throw new Error(`ruta inesperada ${path}`);
  });
  await act(async () => root.render(<AssignCourseDialog people={people} initialUserIds={initialUserIds} onClose={onClose} onAssigned={onAssigned} />));
  await act(async () => {});
};
const submitButton = () => [...document.body.querySelectorAll("button")].find(button => button.textContent.startsWith("Asignar"));
const click = async element => act(async () => element.click());
const pickCourse = async title => {
  await click(document.body.querySelector('[role="combobox"]'));
  const option = [...document.body.querySelectorAll('[role="option"]')].find(item => item.textContent.includes(title));
  await act(async () => option.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
};
const checkboxOf = name => [...document.body.querySelectorAll(".assign-course__row")].find(row => row.textContent.includes(name)).querySelector("input");
const typeDate = async value => {
  const input = document.body.querySelector('input[type="date"]');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  await act(async () => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  apiRequest.mockReset();
  onAssigned = vi.fn();
  onClose = vi.fn();
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

describe("Asignar un curso", () => {
  it("no deja asignar hasta elegir curso y al menos una persona; manda solo lo elegido con la fecha propuesta", async () => {
    await mountDialog();
    expect(submitButton().disabled).toBe(true);
    await pickCourse("Excel básico");
    expect(submitButton().disabled).toBe(true);
    await click(checkboxOf("Luis Gómez"));
    expect(submitButton().textContent).toBe("Asignar a 1 persona");
    expect(submitButton().disabled).toBe(false);

    await click(submitButton());
    const call = apiRequest.mock.calls.find(([path]) => path === "/company-profile/assignments");
    expect(call[1]).toMatchObject({ method: "POST", body: { courseId: "c1", userIds: ["u2"] } });
    expect(call[1].body.dueAt).toBe(endOfLocalDay(dateInDays(30)));
    expect(onAssigned).toHaveBeenCalledWith(expect.objectContaining({ summary: { assigned: 1 } }));
  });

  it("abierto desde el perfil de una persona, ya la trae marcada", async () => {
    await mountDialog({ initialUserIds: ["u1"] });
    expect(checkboxOf("Ana Pérez").checked).toBe(true);
    expect(checkboxOf("Luis Gómez").checked).toBe(false);
  });

  it("un curso sin plazo exige elegir fecha; con fecha manda el fin de ese día", async () => {
    await mountDialog();
    await pickCourse("Liderazgo");
    expect(document.body.textContent).toContain("este curso no tiene un plazo definido");
    await click(checkboxOf("Ana Pérez"));
    expect(submitButton().disabled).toBe(true);

    const date = tomorrowText(new Date(Date.now() + 7 * 86_400_000));
    await typeDate(date);
    expect(submitButton().disabled).toBe(false);
    await click(submitButton());
    expect(apiRequest.mock.calls.at(-1)[1].body.dueAt).toBe(endOfLocalDay(date));
  });

  it("con plazo del curso propone la fecha y se puede cambiar; «seleccionar todas» marca y desmarca a las que se ven", async () => {
    await mountDialog();
    await pickCourse("Excel básico");
    expect(document.body.textContent).toContain("Propuesta según el plazo del curso (30 días)");
    expect(document.body.querySelector('input[type="date"]').value).toBe(dateInDays(30));
    await typeDate(dateInDays(10));
    expect(document.body.querySelector('input[type="date"]').value).toBe(dateInDays(10));
    const all = [...document.body.querySelectorAll(".assign-course__row--all input")][0];
    await click(all);
    expect(checkboxOf("Ana Pérez").checked && checkboxOf("Luis Gómez").checked).toBe(true);
    await click(all);
    expect(checkboxOf("Ana Pérez").checked || checkboxOf("Luis Gómez").checked).toBe(false);
  });

  it("con más de 200 personas marcadas avisa cuántas sobran y no deja asignar", async () => {
    const many = Array.from({ length: 205 }, (_, index) => ({ id: `m${index}`, name: `Persona ${index}`, email: `m${index}@x.co`, cargo: "Analista" }));
    apiRequest.mockImplementation(async path => { if (path === "/company-profile/assignable-courses") return { courses }; throw new Error(path); });
    await act(async () => root.render(<AssignCourseDialog people={many} onClose={onClose} onAssigned={onAssigned} />));
    await act(async () => {});
    await pickCourse("Excel básico");
    await click([...document.body.querySelectorAll(".assign-course__row--all input")][0]);
    expect(document.body.textContent).toContain("Puedes asignar a 200 personas por vez y llevas 205. Desmarca 5");
    expect(submitButton().disabled).toBe(true);
    await click(checkboxOf("Persona 0"));
    await click(checkboxOf("Persona 1"));
    await click(checkboxOf("Persona 2"));
    await click(checkboxOf("Persona 3"));
    await click(checkboxOf("Persona 4"));
    expect(document.body.textContent).not.toContain("Puedes asignar a 200");
    expect(submitButton().disabled).toBe(false);
  });

  it("la búsqueda filtra por nombre o cargo", async () => {
    await mountDialog();
    const search = document.body.querySelector('input[aria-label="Buscar personas"]');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    await act(async () => { setter.call(search, "vendedor"); search.dispatchEvent(new Event("input", { bubbles: true })); });
    const rows = [...document.body.querySelectorAll(".assign-course__list .assign-course__row")];
    expect(rows.map(row => row.textContent)).toEqual(["Luis GómezVendedor"]);
  });

  it("si el servidor rechaza, muestra el motivo y deja reintentar sin cerrar", async () => {
    await mountDialog();
    apiRequest.mockImplementation(async path => { if (path === "/company-profile/assignable-courses") return { courses }; throw new Error("Ese curso no está disponible para tu empresa."); });
    await pickCourse("Excel básico");
    await click(checkboxOf("Ana Pérez"));
    await click(submitButton());
    expect(document.body.textContent).toContain("Ese curso no está disponible para tu empresa.");
    expect(onAssigned).not.toHaveBeenCalled();
    expect(submitButton().disabled).toBe(false);
  });

  it("sin cursos publicados avisa y sin error de carga lo dice", async () => {
    await mountDialog({ catalog: { courses: [] } });
    expect(document.body.textContent).toContain("aún no tiene cursos publicados");
    expect(document.body.querySelector('[role="combobox"]')).toBeNull();
  });
});

describe("resumen de la asignación", () => {
  it("cuenta solo lo que ocurrió y juzga si hubo efecto", () => {
    expect(describeAssignment({ assigned: 2, upgraded: 1, already_assigned: 1, already_completed: 0, not_eligible: 2 })).toEqual({ text: "3 personas asignadas · 1 ya lo tenía asignado · 2 no corresponden", ok: true });
    expect(describeAssignment({ assigned: 1 }).text).toBe("1 persona asignada");
    expect(describeAssignment({ not_eligible: 1 })).toEqual({ text: "1 no corresponde", ok: false });
    expect(describeAssignment({ already_completed: 3 }).text).toBe("3 ya lo completaron");
    expect(describeAssignment({}).text).toBe("No hubo cambios.");
  });

  it("la fecha elegida pasa al fin de ese día local y las entradas inválidas no producen fecha", () => {
    const iso = endOfLocalDay("2030-03-05");
    const local = new Date(iso);
    expect([local.getFullYear(), local.getMonth(), local.getDate(), local.getHours(), local.getMinutes()]).toEqual([2030, 2, 5, 23, 59]);
    expect(endOfLocalDay("")).toBe("");
    expect(endOfLocalDay("05/03/2030")).toBe("");
    expect(tomorrowText(new Date(2030, 0, 31, 22, 0))).toBe("2030-02-01");
  });
});
