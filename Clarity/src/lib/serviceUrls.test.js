import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { API_URL } from "./apiClient";
import { getDeveloperMetrics } from "@/pages/DashboardDeveloper/Dashboard/services/dashboardService";
import { getTaxonomyItems, saveTaxonomyItem } from "@/pages/DashboardDeveloper/Settings/services/settingsService";
import {
  createTicket,
  deleteTicket,
  getLmsCompanies,
  getTicketById,
  getTickets,
  updateStatus,
} from "@/features/tickets/services/ticketService";
import { createCourse, deleteCourse, getCourses, updateCourse } from "@/features/courses/services/courseService";
import { deleteCompany, employeeTemplateUrl, listCompanies, setCompanyStatus } from "@/pages/DashboardDeveloper/Usuarios/services/adminService";
import { providerCourseApi, getProviderTaxonomy } from "@/pages/DashboardProvider/Cursos/services/providerCourseService";
import { inviteInstructor, listTeam, removeMember } from "@/pages/DashboardProvider/Equipo/services/providerTeamService";
import { getMyCompanyContext, rewriteAnswer } from "@/pages/CompanyContext/services/companyContextService";

// Contrato de los servicios migrados al cliente común: qué ruta y qué método
// llegan al backend. Si un prefijo se pierde, esta prueba lo detecta.

const ok = (body = []) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
let fetchMock;

beforeEach(() => {
  fetchMock = vi.fn(async () => ok({ ok: true, data: [] }));
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1);
  return { path: String(url).replace(API_URL, ""), method: init?.method ?? "GET", credentials: init?.credentials };
};

describe("tickets", () => {
  it.each([
    ["listar", () => getTickets(), "/tickets", "GET"],
    ["listar por estado", () => getTickets("pending"), "/tickets?status=pending", "GET"],
    ["detalle", () => getTicketById("t1"), "/tickets/t1", "GET"],
    ["crear", () => createTicket({ title: "x" }), "/tickets", "POST"],
    ["cambiar estado", () => updateStatus("t1", "resolved"), "/tickets/t1/status", "PATCH"],
    ["borrar", () => deleteTicket("t1"), "/tickets/t1", "DELETE"],
    ["empresas", () => getLmsCompanies(), "/users/companies", "GET"],
  ])("%s", async (_name, call, path, method) => {
    await call();
    expect(lastCall()).toEqual({ path, method, credentials: "include" });
  });
});

describe("administración (Developer)", () => {
  it.each([
    ["empresas", () => listCompanies(), "/admin/companies", "GET"],
    ["estado de empresa", () => setCompanyStatus("o1", "inactive"), "/admin/companies/o1/status", "PATCH"],
    ["borrar empresa", () => deleteCompany("o1"), "/admin/companies/o1", "DELETE"],
  ])("%s", async (_name, call, path, method) => {
    await call();
    expect(lastCall()).toEqual({ path, method, credentials: "include" });
  });

  it("la plantilla de empleados es un enlace directo con la URL completa", () => {
    expect(employeeTemplateUrl).toBe(`${API_URL}/admin/employee-template`);
  });
});

describe("cursos", () => {
  it.each([
    ["listar (Developer)", () => getCourses(), "/courses", "GET"],
    ["crear", () => createCourse({ title: "x" }), "/courses", "POST"],
    ["actualizar", () => updateCourse("c1", { title: "x" }), "/courses/c1", "PUT"],
    ["borrar", () => deleteCourse("c1"), "/courses/c1", "DELETE"],
    ["listar (proveedor)", () => providerCourseApi.getCourses(), "/provider/courses", "GET"],
    ["enviar a revisión", () => providerCourseApi.submitCourseForReview("c1"), "/provider/courses/c1/submit", "POST"],
    ["tomar revisión", () => providerCourseApi.claimReview("c1"), "/provider/courses/c1/claim", "POST"],
    ["taxonomía del proveedor", () => getProviderTaxonomy(), "/provider/taxonomy", "GET"],
  ])("%s", async (_name, call, path, method) => {
    await call();
    expect(lastCall()).toEqual({ path, method, credentials: "include" });
  });
});

describe("otros servicios", () => {
  it.each([
    ["taxonomía", () => getTaxonomyItems(), "/taxonomy", "GET"],
    ["métricas", () => getDeveloperMetrics(), "/dashboard/metrics", "GET"],
    ["equipo del proveedor", () => listTeam(), "/provider/team", "GET"],
    ["invitar profesor", () => inviteInstructor({ name: "Ana", email: "a@b.co" }), "/provider/team/invitations", "POST"],
    ["quitar miembro", () => removeMember("access", "m1"), "/provider/team/members/access/m1", "DELETE"],
    ["información de la empresa", () => getMyCompanyContext(), "/company-context", "GET"],
    ["reescribir con IA", () => rewriteAnswer("activity", "texto"), "/company-context/rewrite", "POST"],
  ])("%s", async (_name, call, path, method) => {
    await call();
    expect(lastCall()).toEqual({ path, method, credentials: "include" });
  });
});

describe("guardar una habilidad", () => {
  it("envía el POST y luego vuelve a leer la lista", async () => {
    await saveTaxonomyItem({ skill: "x" });
    const [[firstUrl, firstInit], [secondUrl, secondInit]] = fetchMock.mock.calls;
    expect([String(firstUrl).replace(API_URL, ""), firstInit.method]).toEqual(["/taxonomy", "POST"]);
    expect([String(secondUrl).replace(API_URL, ""), secondInit?.method ?? "GET"]).toEqual(["/taxonomy", "GET"]);
  });
});
