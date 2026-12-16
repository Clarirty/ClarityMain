import { describe, expect, it } from "vitest";
import { PERSONALIZATION, briefRows, describeEvent, pendingPositionKeys, rowActions, summarizeGenerate } from "./bankLabels";

const bank = (overrides = {}) => ({ id: "b1", status: "ready", usesContext: true, variants: { expected: 2, ready: 2 }, ...overrides });
const position = (state, extra = {}) => ({ positionKey: state, name: state, people: 2, state, bank: null, ...extra });
const overview = (positions) => ({ context: { used: true }, positions });

describe("qué botones tiene cada fila", () => {
  it("sin banco: solo Generar", () => {
    expect(rowActions(position("none"))).toMatchObject({ generate: true, retry: false, view: false, regenerate: false, retire: false, bank: null });
  });

  it("generando: solo Ver", () => {
    const p = position("generating", { bank: bank({ status: "generating" }) });
    expect(rowActions(p)).toMatchObject({ generate: false, retry: false, view: true, regenerate: false, retire: false });
  });

  it("listo: Ver, Regenerar y Retirar", () => {
    const p = position("ready", { bank: bank() });
    expect(rowActions(p)).toMatchObject({ generate: false, view: true, regenerate: true, retire: true });
  });

  it("falló: Reintentar (y Ver), sin Generar aparte", () => {
    const p = position("failed", { bank: bank({ status: "failed" }) });
    expect(rowActions(p)).toMatchObject({ generate: false, retry: true, view: true, regenerate: false });
  });

  it("el banco de la fila es el que dice el cargo", () => {
    const own = bank({ id: "own" });
    expect(rowActions(position("ready", { bank: own })).bank.id).toBe("own");
  });
});

describe("cargos pendientes de generar", () => {
  const positions = [position("none"), position("failed"), position("generating"), position("ready")];

  it("incluye los cargos sin banco y los que fallaron", () => {
    expect(pendingPositionKeys(overview(positions))).toEqual(["none", "failed"]);
  });

  it("sin datos no hay nada pendiente", () => {
    expect(pendingPositionKeys(null)).toEqual([]);
  });
});

describe("personalización del banco", () => {
  it("dice si se ambientó en la empresa o se generó solo con el cargo", () => {
    expect(PERSONALIZATION[true].label).toBe("Con contexto de la empresa");
    expect(PERSONALIZATION[false].label).toBe("Solo con el cargo");
  });
});

describe("mensaje al pedir los bancos", () => {
  const result = (...actions) => ({ results: actions.map((action) => ({ action })) });

  it("cuenta los iniciados con su plural y los que ya existían", () => {
    expect(summarizeGenerate(result("enqueued"))).toBe("Se pusieron en marcha 1 banco.");
    expect(summarizeGenerate(result("enqueued", "enqueued", "already_ready", "already_generating"))).toBe("Se pusieron en marcha 2 bancos. 2 cargos ya tenían su banco.");
    expect(summarizeGenerate(result("already_ready"))).toBe("1 cargo ya tenía su banco.");
  });

  it("avisa de los que ya no están en la planta y de cuando no hay nada", () => {
    expect(summarizeGenerate(result("not_in_roster"))).toBe("1 cargo no está en la planta.");
    expect(summarizeGenerate(result())).toBe("No había nada por generar.");
  });
});

describe("el resumen de la empresa", () => {
  it("muestra solo las secciones con información, en un orden fijo", () => {
    const rows = briefRows({ estilo: [], herramientas: ["SAP", "Zoho"], actividad: "Distribución de alimentos", brechas: [], equipo: { tamano: "20", nivel_digital: "bajo" }, objetivos: ["Reducir errores"] });
    expect(rows.map((row) => row.label)).toEqual(["Actividad", "Objetivos", "Herramientas", "Equipo"]);
    expect(rows[0].items).toEqual(["Distribución de alimentos"]);
    expect(rows[3].items).toEqual(["Tamaño: 20", "Nivel digital: bajo"]);
  });

  it("tolera que no haya resumen", () => {
    expect(briefRows(null)).toEqual([]);
    expect(briefRows({})).toEqual([]);
  });
});

describe("el historial en español", () => {
  const text = (action, details = {}, extra = {}) => describeEvent({ action, details, ...extra });

  it("cuenta lo que pasó con los datos del evento", () => {
    expect(text("variant_ready", { variant_no: 2 })).toBe("Variante 2 lista");
    expect(text("job_started", { variant_no: 1, attempt: 0 })).toBe("Empezó a generarse (variante 1), intento 1");
    expect(text("job_retried", { wait_seconds: 300, error_code: "generation_failed" })).toBe("Se reintentará en 5 min — Gemini no devolvió preguntas válidas");
    expect(text("gemini_call", { model: "gemini-lite", outcome: "ok", accepted: 9, requested: 9 })).toBe("Llamada a Gemini (gemini-lite): Correcta, 9 de 9 competencias");
    expect(text("gemini_call", { purpose: "verify", model: "gemini-lite", outcome: "ok", accepted: 8, requested: 9 })).toBe("Revisión independiente de las respuestas (gemini-lite): Correcta, 8 de 9 competencias");
    expect(text("quota_pause_started", { retry_after_seconds: 90 })).toBe("Gemini sin cuota: la cola se pausó 90 s");
    expect(text("bank_retired", { reason: "Cargo mal escrito" })).toBe("Banco retirado: Cargo mal escrito");
    expect(text("bank_generation_requested", { variants: 2 })).toBe("Se pidió generar el banco con 2 variantes");
  });

  it("usa la variante del evento cuando el detalle no la trae, y deja pasar acciones desconocidas", () => {
    expect(text("variant_failed", {}, { variantNo: 1 })).toBe("La variante 1 falló");
    expect(text("accion_nueva")).toBe("accion_nueva");
  });

  it("no inventa un motivo cuando el código de error no se conoce", () => {
    expect(text("job_failed", { error_code: "otro_error" })).toBe("La generación falló: otro_error");
  });
});

describe("presentación de la pestaña Por cargo", () => {
  it("las llamadas de verificación se distinguen de las de generación", async () => {
    const { runPurpose } = await import("./bankLabels");
    expect(runPurpose({ promptVersion: "exam-v3" })).toBe("Generación");
    expect(runPurpose({ promptVersion: "verify-v1" })).toBe("Revisión");
    expect(runPurpose({})).toBe("Generación");
  });

  it("cada evento tiene un color según cómo terminó", async () => {
    const { eventTone } = await import("./bankLabels");
    expect(eventTone("bank_ready")).toBe("success");
    expect(eventTone("job_failed")).toBe("danger");
    expect(eventTone("quota_pause_started")).toBe("warning");
    expect(eventTone("bank_retired")).toBe("neutral");
    expect(eventTone("job_started")).toBe("info");
    expect(eventTone("accion_nueva")).toBe("info");
  });

  it("agrupa las preguntas por competencia sin cambiar su orden", async () => {
    const { groupBySkill } = await import("./bankLabels");
    const groups = groupBySkill([
      { id: 1, skillId: "a", skillName: "Excel" }, { id: 2, skillId: "a", skillName: "Excel" }, { id: 3, skillId: "b", skillName: null }, { id: 4, skillId: "a", skillName: "Excel" },
    ]);
    expect(groups.map((group) => [group.skillName, group.questions.map((question) => question.id)])).toEqual([["Excel", [1, 2, 4]], ["Competencia", [3]]]);
  });
});
