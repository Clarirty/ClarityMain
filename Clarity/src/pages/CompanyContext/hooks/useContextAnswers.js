import { useState } from "react";
import { CONTEXT_QUESTIONS } from "@/features/companyContext/questions";
import { rewriteAnswer } from "../services/companyContextService";

// 422 = el texto no tiene contenido útil (relleno, fuera de tema): la persona debe ampliarlo.
const INSUFFICIENT_STATUS = 422;
const INSUFFICIENT_MESSAGE = "Cuéntanos con un poco más de detalle: incluye datos concretos de tu empresa.";

const initialFields = (initialData) =>
  Object.fromEntries(
    CONTEXT_QUESTIONS.map(({ key }) => {
      const saved = initialData?.answers?.[key];
      return [
        key,
        {
          text: saved?.original ?? "",
          // Versión redactada y el texto al que corresponde: si el texto cambia, se vuelve a redactar.
          final: saved?.aiRewritten ? saved.final : null,
          rewrittenFor: saved?.aiRewritten ? saved.original : null,
          example: false,
          loading: false,
          error: null,
        },
      ];
    })
  );

/**
 * Estado del cuestionario de información de la empresa, compartido por el
 * formulario de edición y el asistente del primer ingreso.
 *
 * Por pregunta se guarda lo que la persona escribió (`original`) y la versión
 * redactada (`final`). La redacción es interna: la persona nunca la ve ni la
 * pide. `prepare` la genera al pasar de pregunta; solo vuelve a pedirla si el
 * texto cambió. Si el servicio de redacción falla se sigue con el texto
 * original, sin avisar; únicamente se frena cuando el texto no tiene contenido.
 */
export function useContextAnswers(initialData) {
  const [fields, setFields] = useState(() => initialFields(initialData));

  const patch = (key, changes) => setFields((f) => ({ ...f, [key]: { ...f[key], ...changes } }));

  const changeText = (key, text) => patch(key, { text, error: null });

  const isComplete = (question) => fields[question.key].text.trim().length >= question.min;

  /** Redacta la respuesta si hace falta. Devuelve `{ ok, final }`; `ok: false` solo si hay que ampliar el texto. */
  const prepare = async (question) => {
    const { key } = question;
    const text = fields[key].text.trim();
    if (fields[key].rewrittenFor === text && fields[key].final) return { ok: true, final: fields[key].final };

    patch(key, { loading: true, error: null });
    try {
      const { text: final } = await rewriteAnswer(key, text);
      patch(key, { final, rewrittenFor: text, loading: false });
      return { ok: true, final };
    } catch (err) {
      if (err.status === INSUFFICIENT_STATUS) {
        patch(key, { loading: false, error: INSUFFICIENT_MESSAGE });
        return { ok: false };
      }
      patch(key, { final: null, rewrittenFor: null, loading: false });
      return { ok: true, final: null };
    }
  };

  /** `finals` permite pasar los resultados recién calculados de `prepare` (el estado aún no se actualizó). */
  const buildPayload = (finals = {}) => ({
    answers: Object.fromEntries(
      CONTEXT_QUESTIONS.map(({ key }) => {
        const original = fields[key].text.trim();
        const final = key in finals ? finals[key] : fields[key].rewrittenFor === original ? fields[key].final : null;
        return [key, { original, final: final || original, aiRewritten: Boolean(final) }];
      })
    ),
  });

  return { fields, patch, changeText, isComplete, prepare, allComplete: CONTEXT_QUESTIONS.every(isComplete), buildPayload };
}
