import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// La gestión por empresa (contexto, competencias y necesidades de contenido) llega por estas funciones.
vi.mock("./services/courseService", async (importOriginal) => ({
  ...(await importOriginal()),
  getCourseContext: vi.fn(async () => ({ role: "Developer", companies: [], legacy_drafts: 0, can_create: true })),
  getCourseTaxonomy: vi.fn(async () => [{ id: "s1", skill: "Liderazgo" }]),
  getContentNeeds: vi.fn(async () => []),
  getCourseAccess: vi.fn(),
  saveCourseAccess: vi.fn(),
}));

import { AuthContext } from "@/auth/context";
import { ToastProvider } from "@/components/feedback";
import CursosManagement from "./CursosManagement";
import { getCourseAccess, getCourseContext, saveCourseAccess } from "./services/courseService";

const assignmentRequest = vi.hoisted(() => vi.fn());
vi.mock('@/lib/apiRequest', () => ({ apiRequest: assignmentRequest }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const course = (overrides) => ({
  description: "Descripción",
  status: "draft",
  review_status: null,
  created_at: "2026-05-01T10:00:00Z",
  content_blocks: [],
  competencies: [],
  version: "1.0",
  ...overrides,
});

const OWN = course({ id: "c1", title: "Curso propio" });
const FROM_PROVIDER = course({ id: "c2", title: "Curso de proveedor", provider_id: "p1", provider_name: "Corporación X", review_status: "in_review" });
const DRAFT_OF_PROVIDER = course({ id: "c3", title: "Borrador del proveedor", provider_id: "p1", provider_name: "Corporación X", review_status: "draft" });
const COMPANY_COURSE = course({ id: "c4", title: "Curso de empresa", owner_company_id: "e1", company_name: "Empresa Azul", can_manage: true });

const session = { user: { id: "u1", workosUserId: "user_1", role: "Developer", isClarityTeam: true }, isLoading: false, isAuthenticated: true };

let root;
let container;
let api;

const makeApi = (courses) => ({
  getCourses: vi.fn(async () => courses),
  createCourse: vi.fn(async () => ({})),
  updateCourse: vi.fn(async () => ({})),
  deleteCourse: vi.fn(async () => ({})),
  claimReview: vi.fn(async () => ({})),
  releaseReview: vi.fn(async () => ({})),
  reviewCourse: vi.fn(async () => ({})),
  submitCourseForReview: vi.fn(async () => ({})),
  withdrawFromReview: vi.fn(async () => ({})),
  createNewVersion: vi.fn(async () => ({})),
  getCourseReviews: vi.fn(async () => []),
  uploadCourseImage: vi.fn(async () => ({})),
});

const settle = async () => {
  for (let tick = 0; tick < 5; tick += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
};

async function open(courses, props = {}, user = session.user) {
  api = makeApi(courses);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <AuthContext.Provider value={{ ...session, user }}>
        <ToastProvider>
          <CursosManagement api={api} loadTaxonomy={async () => []} {...props} />
        </ToastProvider>
      </AuthContext.Provider>
    );
  });
  await settle();
}

const buttons = () => [...document.body.querySelectorAll("button")];
/** Abre el menú de tres puntos de una tarjeta y devuelve los textos de sus opciones. */
const menuOf = async (title) => {
  await click(cardOf(title).querySelector(`[aria-label="Más acciones de ${title}"]`));
  return [...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent.trim());
};
const byText = (text) => buttons().filter((button) => button.textContent.trim() === text);
const click = (node) => act(async () => node.click());
const cardOf = (title) => [...container.querySelectorAll(".catalog-course-card")].find((card) => card.textContent.includes(title));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  assignmentRequest.mockReset();
  assignmentRequest.mockResolvedValue({ people: [], courses: [] });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.restoreAllMocks();
});

describe("CursosManagement: catálogo", () => {
  it("muestra los cursos y las estadísticas del Developer", async () => {
    await open([OWN, FROM_PROVIDER, COMPANY_COURSE]);
    expect(container.textContent).toContain("Curso propio");
    expect(container.textContent).toContain("Curso de proveedor");
    expect(container.textContent).toContain("Cursos totales");
    expect(container.textContent).toContain("1 curso espera tu revisión");
    expect(cardOf('Curso de empresa').textContent).toContain('Empresa Azul');
    expect(await menuOf('Curso de proveedor')).toContain('Eliminar');
  });

  it("el panel del proveedor resume sus cursos por estado de revisión", async () => {
    await open([DRAFT_OF_PROVIDER], { reviewMode: true });
    expect(container.textContent).toContain("Mis cursos");
    expect(container.textContent).toContain("Cursos totales");
    expect(container.textContent).toContain("En revisión");
    expect(byText("Continuar")).toHaveLength(1);
  });

  it("'Crear' abre el asistente de cursos", async () => {
    await open([OWN]);
    await click(byText("Crear curso")[0]);
    expect(container.querySelector("#course-title")).not.toBeNull();
  });

  it("la capacidad y la importación solo aparece para Developer, junto a Crear", async () => {
    await open([OWN]);
    const actions = container.querySelector(".course-catalog__actions");
    expect(actions.textContent).toContain("Capacidad por empresa");
    expect(actions.textContent).toContain("Importar");
    await act(async () => root.unmount());
    container.remove();

    getCourseContext.mockResolvedValueOnce({ role: "Admin", companies: [], can_create: true });
    await open([OWN]);
    expect(container.textContent).not.toContain("Importar");
  });

  it("sin cupo para crear (`can_create` en falso) el aviso sale solo al intentar crear y se puede cerrar", async () => {
    getCourseContext.mockResolvedValueOnce({ role: "Admin", companies: [], can_create: false });
    await open([OWN]);
    expect(container.textContent).not.toContain("Alcanzaste el límite de cursos");
    expect(byText("Crear curso")[0].disabled).toBe(false);
    await click(byText("Crear curso")[0]);
    expect(container.querySelector("#course-title")).toBeNull();
    expect(container.textContent).toContain("Alcanzaste el límite de cursos");
    await click(container.querySelector('button[aria-label="Cerrar alerta"]'));
    expect(container.textContent).not.toContain("Alcanzaste el límite de cursos");
  });

  it("el admin decide el acceso de su gente a un curso de Clarity sin poder editarlo", async () => {
    getCourseContext.mockResolvedValueOnce({ role: "Admin", companies: [], can_create: true });
    const CLARITY = course({ id: "c5", title: "Ciberseguridad", status: "published", visibility: "global", can_manage: false, access_mode: "suggested" });
    const REQUIRED = course({ id: "c6", title: "Ética", status: "published", visibility: "global", can_manage: false, access_mode: "mandatory", due_days: 30 });
    getCourseAccess.mockResolvedValueOnce({ course_id: "c5", mode: "suggested", due_days: 14, recipient_user_ids: [], recipient_group_ids: [] });
    saveCourseAccess.mockImplementationOnce(async (_id, body) => ({ course_id: "c5", mode: body.mode, due_days: 14, recipient_user_ids: [], recipient_group_ids: [], assigned_now: 3 }));
    await open([CLARITY, REQUIRED, { ...COMPANY_COURSE, status: "published", visibility: "public", access_mode: "suggested" }], { companyAccess: true });
    // Ya no hay botón "Asignar": el acceso se decide en cada curso.
    expect(byText("Asignar")).toHaveLength(0);
    // Los propios van en su pestaña y se gestionan; los ajenos, en «Catálogo disponible», solo ofrecen "Acceso".
    expect(byText("Acceso")).toHaveLength(0);
    expect(await menuOf("Curso de empresa")).toContain("Gestionar");
    await click(document.body);
    await click(byText("Catálogo disponible")[0]);
    expect(byText("Acceso")).toHaveLength(2);
    expect(byText("Gestionar")).toHaveLength(0);
    // La tarjeta solo dice la visibilidad y si es obligatorio, sin el plazo.
    expect(container.textContent).toContain("Obligatorio");
    expect(container.textContent).not.toContain("30 días");
    expect(container.textContent).not.toContain("Sugerencia");
    await click(byText("Acceso")[0]);
    await settle();
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.body.textContent).toContain("Plazo: 14 días");
    const mandatory = [...document.body.querySelectorAll("label")].find((label) => label.textContent.startsWith("Obligatorio para todos")).querySelector("input");
    await click(mandatory);
    await click(byText("Guardar acceso")[0]);
    await settle();
    expect(getCourseAccess).toHaveBeenCalledWith("c5", expect.any(AbortSignal));
    expect(saveCourseAccess).toHaveBeenCalledWith("c5", { mode: "mandatory", recipient_user_ids: [], recipient_group_ids: [] });
    expect(document.body.textContent).toContain("Se asignó como obligatorio a 3 personas");
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(api.getCourses).toHaveBeenCalledTimes(2);
  });

  it("si falla la carga muestra el aviso con la opción de reintentar", async () => {
    getCourseContext.mockRejectedValueOnce(Object.assign(new Error("Falló"), { code: "X" }));
    await open([OWN]);
    expect(container.textContent).toContain("No pudimos cargar el catálogo");
    expect(byText("Reintentar")).toHaveLength(1);
  });
});

describe("CursosManagement: borrar", () => {
  it("pide confirmación, borra el curso elegido y recarga el catálogo", async () => {
    await open([OWN]);
    expect(api.getCourses).toHaveBeenCalledTimes(1);

    await menuOf("Curso propio");
    await click([...document.body.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes("Eliminar")));
    expect(document.body.textContent).toContain("Eliminar curso");
    expect(api.deleteCourse).not.toHaveBeenCalled();

    await click(byText("Eliminar curso")[0]);
    await settle();
    expect(api.deleteCourse).toHaveBeenCalledWith("c1");
    expect(api.getCourses).toHaveBeenCalledTimes(2);
  });

  it("cancelar no borra nada", async () => {
    await open([OWN]);
    await menuOf("Curso propio");
    await click([...document.body.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes("Eliminar")));
    await click(byText("Cancelar")[0]);
    expect(api.deleteCourse).not.toHaveBeenCalled();
  });
});

describe("CursosManagement: revisión", () => {
  it("el Developer toma la revisión de un curso de proveedor y se recarga el catálogo", async () => {
    await open([FROM_PROVIDER]);
    await click(cardOf("Curso de proveedor").querySelector('[aria-label="Más acciones de Curso de proveedor"]'));
    await click([...document.body.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes("Tomar revisión")));
    await settle();

    expect(api.claimReview).toHaveBeenCalledWith("c2");
    expect(api.getCourses).toHaveBeenCalledTimes(2);
  });

  it("'Aprobar' abre el diálogo de decisión para ese curso", async () => {
    await open([FROM_PROVIDER]);
    await click([...cardOf("Curso de proveedor").querySelectorAll("button")].find((button) => button.textContent.trim() === "Aprobar"));
    expect(document.body.textContent).toContain("Curso de proveedor");
    expect(api.reviewCourse).not.toHaveBeenCalled();
  });

  it("un member del equipo no ve Aprobar, Rechazar ni Tomar revisión (el servidor se lo rechaza)", async () => {
    await open([FROM_PROVIDER], {}, { ...session.user, clarityRole: "member" });
    const card = cardOf("Curso de proveedor");
    const labels = [...card.querySelectorAll("button")].map((button) => button.textContent.trim());
    expect(labels).not.toContain("Aprobar");
    expect(labels).not.toContain("Rechazar");
    await click(card.querySelector('[aria-label="Más acciones de Curso de proveedor"]'));
    const items = [...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent);
    expect(items.some((text) => text.includes("Tomar revisión"))).toBe(false);
  });

  it("el proveedor envía un borrador a revisión tras confirmar", async () => {
    await open([DRAFT_OF_PROVIDER], { reviewMode: true });
    await menuOf("Borrador del proveedor");
    await click([...document.body.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes("Enviar a revisión")));
    expect(document.body.textContent).toContain("quedará bloqueado mientras Clarity lo revisa");
    expect(api.submitCourseForReview).not.toHaveBeenCalled();

    const confirm = byText("Enviar a revisión").at(-1);
    await click(confirm);
    await settle();
    expect(api.submitCourseForReview).toHaveBeenCalledWith("c3");
    expect(api.getCourses).toHaveBeenCalledTimes(2);
  });
});
