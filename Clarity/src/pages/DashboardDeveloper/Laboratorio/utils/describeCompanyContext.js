// Por qué un examen no usó el contexto de la empresa (si no hay motivo conocido, no se muestra nada).
const CONTEXT_REASON = {
  no_context: "No aplicado: la empresa aún no completa su cuestionario",
  insufficient: "No aplicado: la información de la empresa es insuficiente",
  error: "No aplicado: no se pudo leer el contexto",
};

/** Texto de la ficha "Contexto de la empresa", o null si el servidor no informó nada. */
export const describeCompanyContext = (context) => {
  if (!context) return null;
  if (context.used) return `Aplicado (${context.source === "profile" ? "perfil de la empresa" : "respuestas de la empresa"})`;
  return CONTEXT_REASON[context.reason] ?? null;
};
