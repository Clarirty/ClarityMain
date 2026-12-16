import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_URL, ApiError, apiFetch, apiRequest, onSessionProblem } from "./apiClient";

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let fetchMock;

beforeEach(() => {
  fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiFetch", () => {
  it("antepone la URL base y siempre manda la cookie de sesión", async () => {
    await apiFetch("/tickets");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API_URL}/tickets`);
    expect(init.credentials).toBe("include");
  });

  it("no deja que una llamada desactive la cookie de sesión", async () => {
    await apiFetch("/tickets", { credentials: "omit" });
    expect(fetchMock.mock.calls[0][1].credentials).toBe("include");
  });

  it("declara JSON cuando el cuerpo es texto, sin pisar un tipo ya definido", async () => {
    await apiFetch("/a", { method: "POST", body: JSON.stringify({ x: 1 }) });
    await apiFetch("/b", { method: "POST", body: "texto", headers: { "Content-Type": "text/plain" } });
    expect(fetchMock.mock.calls[0][1].headers.get("Content-Type")).toBe("application/json");
    expect(fetchMock.mock.calls[1][1].headers.get("Content-Type")).toBe("text/plain");
  });

  it("no fija Content-Type en FormData ni en peticiones sin cuerpo", async () => {
    await apiFetch("/upload", { method: "POST", body: new FormData() });
    await apiFetch("/lista");
    expect(fetchMock.mock.calls[0][1].headers.has("Content-Type")).toBe(false);
    expect(fetchMock.mock.calls[1][1].headers.has("Content-Type")).toBe(false);
  });

  it("devuelve la respuesta tal cual, también cuando es un error", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "falló" }, 500));
    const response = await apiFetch("/x");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "falló" });
  });
});

describe("aviso de problemas de sesión", () => {
  let listener;
  let stop;

  beforeEach(() => {
    listener = vi.fn();
    stop = onSessionProblem(listener);
  });

  afterEach(() => stop());

  it("avisa una vez cuando la API responde 401", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "No autenticado" }, 401));
    await apiFetch("/tickets");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ status: 401 });
  });

  it.each(["suspended", "company_inactive"])("avisa cuando la cuenta está bloqueada (403 %s)", async (code) => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Sin acceso", code }, 403));
    await apiFetch("/tickets");
    expect(listener).toHaveBeenCalledWith({ status: 403, code });
  });

  it("no avisa en un 403 de permisos: la persona sigue con sesión", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "No autorizado" }, 403));
    await apiFetch("/api/admin/companies");
    expect(listener).not.toHaveBeenCalled();
  });

  it("no avisa en un 403 cuyo cuerpo no es JSON, y no lanza", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>prohibido</html>", { status: 403 }));
    await expect(apiFetch("/x")).resolves.toBeInstanceOf(Response);
    expect(listener).not.toHaveBeenCalled();
  });

  it("no avisa con respuestas correctas ni con otros errores", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 200));
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 404));
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 500));
    await apiFetch("/a");
    await apiFetch("/b");
    await apiFetch("/c");
    expect(listener).not.toHaveBeenCalled();
  });

  it("el cuerpo de la respuesta sigue siendo legible después del aviso", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Sin acceso", code: "suspended" }, 403));
    const response = await apiFetch("/x");
    expect(await response.json()).toEqual({ error: "Sin acceso", code: "suspended" });
  });

  it("deja de avisar al darse de baja", async () => {
    stop();
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 401));
    await apiFetch("/x");
    expect(listener).not.toHaveBeenCalled();
  });

  it("sin nadie escuchando, un 401 no rompe nada", async () => {
    stop();
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 401));
    await expect(apiFetch("/x")).resolves.toBeInstanceOf(Response);
  });
});

describe("apiRequest", () => {
  it("devuelve el JSON de una respuesta correcta", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([{ id: 1 }]));
    await expect(apiRequest("/cursos")).resolves.toEqual([{ id: 1 }]);
  });

  it("lanza ApiError con el mensaje, el estado y los datos del servidor", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Revisa los datos", fieldErrors: { title: "Falta" }, code: "validation" }, 400));
    const error = await apiRequest("/cursos", { method: "POST", body: "{}" }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toBe("Revisa los datos");
    expect(error.status).toBe(400);
    expect(error.code).toBe("validation");
    expect(error.fieldErrors).toEqual({ title: "Falta" });
  });

  it("usa un mensaje genérico cuando el servidor no manda uno", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>boom</html>", { status: 502 }));
    const error = await apiRequest("/x").catch((e) => e);
    expect(error.message).toBe("Error HTTP 502");
    expect(error.status).toBe(502);
  });

  it("si no hay conexión lanza ApiError con estado 0 y un mensaje claro", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const error = await apiRequest("/x").catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(error.message).toMatch(/conectar/i);
  });

  it("un 401 también avisa de la sesión", async () => {
    const listener = vi.fn();
    const stop = onSessionProblem(listener);
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "No autenticado" }, 401));
    await apiRequest("/x").catch(() => {});
    expect(listener).toHaveBeenCalledWith({ status: 401 });
    stop();
  });
});

describe("apiRequest con cuerpo de objeto", () => {
  it("envía un objeto como JSON y rechaza más de 10 MB antes de enviar", async () => {
    const sent = [];
    vi.stubGlobal("fetch", vi.fn(async (url, init) => {
      sent.push(init);
      return { ok: true, status: 200, json: async () => ({ ok: true }), clone() { return this; } };
    }));
    await apiRequest("/x", { method: "POST", body: { a: 1 } });
    expect(sent[0].body).toBe('{"a":1}');
    expect(new Headers(sent[0].headers).get("Content-Type")).toBe("application/json");

    const error = await apiRequest("/x", { method: "POST", body: { big: "x".repeat(10_000_001) } }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe("REQUEST_TOO_LARGE");
    expect(sent).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it("un error del servidor expone sus detalles también como details", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 409, json: async () => ({ error: "choque", code: "X", failedSkills: [1] }), clone() { return this; } })));
    const error = await apiRequest("/x").catch((e) => e);
    expect(error.details.failedSkills).toEqual([1]);
    vi.unstubAllGlobals();
  });
});
