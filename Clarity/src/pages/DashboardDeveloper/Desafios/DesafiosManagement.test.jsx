import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listManagedChallenges = vi.fn();
const setChallengePublication = vi.fn();
vi.mock("@/features/challenges/services/challengeService", () => ({
  listManagedChallenges: (...args) => listManagedChallenges(...args),
  setChallengePublication: (...args) => setChallengePublication(...args),
}));
vi.mock("@/features/challenges/components/ChallengePlayer/ChallengePlayer", () => ({
  default: ({ challengeId, mode }) => <div>Probando {challengeId} en {mode}</div>,
}));
const toast = { success: vi.fn(), error: vi.fn() };
vi.mock("@/components/feedback", async (original) => ({ ...(await original()), useToast: () => toast }));

import DesafiosManagement from "./DesafiosManagement";
import { filterChallenges, publicationState, sameCompetency } from "./desafiosFilters";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const item = (overrides = {}) => ({
  id: "el-informe", version: 1, title: "El informe que nunca llega", competency: "Comunicación asertiva",
  format: "Escena simulada", level: "Medio", minutes: 5, summary: "Resumen",
  publication: null, visible: false, stats: { started: 3, completed: 2 }, ...overrides,
});

let root;
let container;
const text = () => document.body.textContent;
const button = (label) => [...document.body.querySelectorAll("button")].find((node) => node.textContent.trim() === label);

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listManagedChallenges.mockReset();
  setChallengePublication.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Developer › Desafíos", () => {
  it("dice si un desafío está publicado, pendiente de una versión nueva o sin publicar", () => {
    expect(publicationState(item({ visible: true, publication: { status: "published", version: 1 } })).label).toBe("Publicado · versión 1");
    expect(publicationState(item({ version: 2, publication: { status: "published", version: 1 } })).label).toMatch(/Versión 2 sin publicar/);
    expect(publicationState(item({ publication: { status: "retired", version: 1 } })).label).toBe("Retirado");
    expect(publicationState(item()).label).toBe("Sin publicar");
  });

  it("publica tras confirmar y permite probar sin guardar", async () => {
    listManagedChallenges.mockResolvedValue({ challenges: [item()] });
    setChallengePublication.mockResolvedValue({ challenges: [item({ visible: true, publication: { status: "published", version: 1 } })] });
    await act(async () => { root.render(<DesafiosManagement />); });
    expect(text()).toContain("3 lo empezaron");
    expect(text()).toContain("2 lo completaron");

    await act(async () => { button("Publicar").click(); });
    await act(async () => { [...document.body.querySelectorAll('[role="dialog"] button')].find((item) => item.textContent.trim() === "Publicar").click(); });
    expect(setChallengePublication).toHaveBeenCalledWith("el-informe", "published");
    expect(text()).toContain("Publicado");
    expect(toast.success).toHaveBeenCalledWith("Desafío publicado.");

    await act(async () => { button("Probar").click(); });
    expect(text()).toContain("Probando el-informe en preview");
  });

  it("filtra por búsqueda sin tildes, competencia, formato y estado", () => {
    const list = [
      item(),
      item({ id: "diapositiva", title: "La diapositiva que nadie lee", competency: "Presentaciones efectivas", format: "Decisiones", visible: true, publication: { status: "published", version: 1 } }),
    ];
    expect(filterChallenges(list, { query: "DIAPOSITIVA", competency: "", format: "", state: "" }).map((c) => c.id)).toEqual(["diapositiva"]);
    expect(filterChallenges(list, { query: "comunicacion", competency: "", format: "", state: "" }).map((c) => c.id)).toEqual(["el-informe"]);
    expect(filterChallenges(list, { query: "", competency: "Presentaciones efectivas", format: "", state: "" })).toHaveLength(1);
    expect(filterChallenges(list, { query: "", competency: "", format: "Escena simulada", state: "" }).map((c) => c.id)).toEqual(["el-informe"]);
    expect(filterChallenges(list, { query: "", competency: "", format: "", state: "published" }).map((c) => c.id)).toEqual(["diapositiva"]);
    expect(filterChallenges(list, { query: "", competency: "", format: "", state: "draft" }).map((c) => c.id)).toEqual(["el-informe"]);
    expect(filterChallenges([item({ needed: 2 }), item({ id: "otro", needed: 0 })], { query: "", competency: "", format: "", state: "needed" }).map((c) => c.id)).toEqual(["el-informe"]);
    expect(sameCompetency("Comunicación  asertiva", "comunicacion asertiva")).toBe(true);
  });

  const demand = {
    target: 3, threshold: 70, uncovered: 2,
    competencies: [
      { competency: "comunicación asertiva", people: 4, published: 0, ready: 1 },
      { competency: "Negociación", people: 1, published: 0, ready: 0 },
      { competency: "Presentaciones efectivas", people: 2, published: 3, ready: 0 },
    ],
  };

  it("marca con ⚠ los desafíos sin publicar que alguien necesita y ya no muestra el aviso amarillo", async () => {
    listManagedChallenges.mockResolvedValue({
      challenges: [item({ needed: 4 }), item({ id: "publicado", title: "Publicado", visible: true, publication: { status: "published", version: 1 } })],
      coverage: { published: 1, unpublished: 1, per_day: { routine: 1, intensive: 3 }, today: { people: 3, intensive: 2, short: 2 } },
      demand,
    });
    await act(async () => { root.render(<DesafiosManagement />); });
    const marks = container.querySelectorAll(".desafios-admin__needed");
    expect(marks).toHaveLength(1);
    expect(marks[0].getAttribute("aria-label")).toBe("Se necesita: 4 personas tienen esta competencia bajo la meta");
    expect(text()).not.toContain("Faltan desafíos publicados");
    expect(container.querySelector(".desafios-admin__demand-count").textContent).toBe("2");
  });

  it("el botón de arriba abre las competencias que piden desafíos y desde ahí filtra la lista", async () => {
    listManagedChallenges.mockResolvedValue({
      challenges: [item({ needed: 4 }), item({ id: "diapositiva", title: "La diapositiva", competency: "Presentaciones efectivas" })],
      coverage: { published: 0, unpublished: 2, per_day: { routine: 1, intensive: 3 }, today: { people: 3, intensive: 2, short: 2 } },
      demand,
    });
    await act(async () => { root.render(<DesafiosManagement />); });
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector(".desafios-admin__uncovered").textContent).toContain("Negociación");
    await act(async () => { container.querySelector(".desafios-admin__demand").click(); });
    const panel = document.body.querySelector('[role="dialog"]');
    expect(panel.textContent).toContain("Competencias que piden desafíos");
    expect(panel.textContent).toContain("Hoy 2 personas recibieron menos desafíos");
    expect(panel.textContent).toContain("4 personas la necesitan · 0 de 3 publicados · 1 listo para publicar");
    expect(panel.textContent).toContain("1 persona la necesita · 0 de 3 publicados · hay que crearlos por PR");
    expect(panel.textContent).toContain("Faltan 3");
    expect(panel.textContent).toContain("Cubierta");
    expect(panel.querySelector('button[aria-label="Ver desafíos de Negociación"]')).toBeNull();

    await act(async () => { panel.querySelector('button[aria-label="Ver desafíos de comunicación asertiva"]').click(); });
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(text()).toContain("1 de 2 desafíos");
    expect(text()).toContain("El informe que nunca llega");
    expect(text()).not.toContain("La diapositiva");
  });

  it("sin datos de demanda no muestra el botón", async () => {
    listManagedChallenges.mockResolvedValue({ challenges: [item()], demand: null });
    await act(async () => { root.render(<DesafiosManagement />); });
    expect(container.querySelector(".desafios-admin__demand")).toBeNull();
    expect(container.querySelector(".desafios-admin__needed")).toBeNull();
  });
});
