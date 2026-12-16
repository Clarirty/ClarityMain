import React, { useState } from "react";
import { CONTEXT_QUESTIONS } from "@/features/companyContext/questions";
import { formatDate } from "@/lib/formatDate";
import "./ContextSummary.css";

/**
 * Vista de solo lectura de la información de la empresa. Muestra la versión
 * final (la que usan los cursos).
 *
 * @param {boolean} [showSource] - Solo para el equipo de Clarity: permite alternar con el texto
 *   original que escribió la empresa. La empresa nunca ve que hubo una redacción.
 */
const ContextSummary = ({ context, showSource = false }) => {
  const [showOriginal, setShowOriginal] = useState({});

  return (
    <div className="context-summary">
      <div className="context-summary__meta">
        {context.updatedAt && <span>Actualizado el {formatDate(context.updatedAt)}</span>}
        {context.completedByEmail && <span>por {context.completedByEmail}</span>}
      </div>

      {CONTEXT_QUESTIONS.map(({ key, label }) => {
        const answer = context.answers?.[key];
        if (!answer) return null;
        const differs = showSource && answer.aiRewritten && answer.original !== answer.final;
        const original = showOriginal[key];

        return (
          <div className="context-summary__item" key={key}>
            <h4 className="context-summary__label">{label}</h4>
            <p className="context-summary__text">{original ? answer.original : answer.final}</p>
            <div className="context-summary__foot">
              {differs && (
                <button type="button" className="context-summary__toggle" onClick={() => setShowOriginal((s) => ({ ...s, [key]: !s[key] }))}>
                  {original ? "Ver versión redactada" : "Ver texto original"}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ContextSummary;
