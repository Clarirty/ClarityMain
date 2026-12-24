import React from "react";
import { AlertCircle, Check, Plus, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/feedback";
import { isQuestionIncomplete } from "./pieceInfo";

const DEFAULT_QUESTION = { question: "", options: ["Opción A", "Opción B", "Opción C", "Opción D"], correctIndex: 0 };

/**
 * Respuesta correcta después de quitar la opción `removed`: si se quita una anterior, la correcta se
 * corre un lugar (antes quedaba marcada otra opción); si se quita la propia correcta, pasa a la primera.
 */
function correctIndexAfterRemoving(correctIndex, removed) {
  if (removed === correctIndex) return 0;
  return removed < correctIndex ? correctIndex - 1 : correctIndex;
}

/** Editor de las preguntas de un quiz: texto, opciones, respuesta correcta y altas/bajas. */
const QuizBlockEditor = ({ block, onUpdate }) => {
  const { confirm, confirmDialog } = useConfirm();
  const questionsOf = () => [...(block.data?.questions || [])];
  const save = (questions) => onUpdate(block.id, { data: { ...block.data, questions } });

  const removeQuestion = async (q, qIdx) => {
    const ok = await confirm({
      title: "Eliminar pregunta",
      description: `Se quitará la pregunta ${qIdx + 1}${q.question?.trim() ? ` («${q.question.trim()}»)` : ""} con sus opciones. El cambio queda en el curso cuando lo guardes.`,
      confirmLabel: "Eliminar pregunta",
      tone: "danger",
    });
    if (ok) save(questionsOf().filter((_, i) => i !== qIdx));
  };

  // Una opción vacía se quita sin preguntar (no se pierde nada); una con texto, o la correcta, se confirma.
  const removeOption = async (q, qIdx, optIdx) => {
    const text = (q.options[optIdx] || "").trim();
    const isCorrect = q.correctIndex === optIdx;
    if (text || isCorrect) {
      const ok = await confirm({
        title: "Eliminar opción",
        description: `Se quitará la opción ${String.fromCharCode(65 + optIdx)}${text ? ` («${text}»)` : ""}.${isCorrect ? " Era la respuesta correcta: revisa cuál queda marcada." : ""}`,
        confirmLabel: "Eliminar opción",
        tone: "danger",
      });
      if (!ok) return;
    }
    const questions = questionsOf();
    const options = q.options.filter((_, i) => i !== optIdx);
    questions[qIdx] = { ...questions[qIdx], options, correctIndex: correctIndexAfterRemoving(q.correctIndex, optIdx) };
    save(questions);
  };

  return (
    <div className="quiz-detail-editor">
      {(block.data?.questions || [DEFAULT_QUESTION]).map((q, qIdx) => (
        <fieldset key={qIdx} className={`quiz-question-card${isQuestionIncomplete(q) ? " is-error" : ""}`}>
          <legend className="course-sr-only">Pregunta {qIdx + 1}</legend>
          <span className="quiz-question-card__label">Pregunta {qIdx + 1}</span>
          <div className="quiz-question-card__header">
            <textarea
              aria-label={`Pregunta ${qIdx + 1}`}
              rows={1}
              className="quiz-question-input"
              placeholder="¿Cuál es el concepto clave de esta lección?"
              value={q.question || ""}
              onChange={(e) => {
                e.target.style.height = "auto";
                e.target.style.height = e.target.scrollHeight + "px";
                const questions = questionsOf();
                questions[qIdx] = { ...questions[qIdx], question: e.target.value };
                save(questions);
              }}
            />
            <button
              type="button"
              className="piece-btn piece-btn--delete"
              onClick={() => removeQuestion(q, qIdx)}
              title="Eliminar pregunta"
              aria-label={`Eliminar pregunta ${qIdx + 1}`}
            >
              <Trash2 size={16} />
            </button>
          </div>

          <div className="quiz-options-list">
            {(q.options || DEFAULT_QUESTION.options).map((opt, optIdx) => (
              <div key={optIdx} className={`quiz-option-item${q.correctIndex === optIdx ? " is-correct" : ""}`}>
                <input
                  type="radio"
                  aria-label={`Marcar como correcta la opción ${optIdx + 1} de la pregunta ${qIdx + 1}`}
                  name={`quiz-correct-${qIdx}`}
                  checked={q.correctIndex === optIdx}
                  onChange={() => {
                    const questions = questionsOf();
                    questions[qIdx] = { ...questions[qIdx], correctIndex: optIdx };
                    save(questions);
                  }}
                />
                <textarea
                  rows={1}
                  aria-label={`Opción ${optIdx + 1} de la pregunta ${qIdx + 1}`}
                  className="quiz-option-input"
                  value={opt}
                  placeholder={`Opción ${optIdx + 1}`}
                  onChange={(e) => {
                    e.target.style.height = "auto";
                    e.target.style.height = e.target.scrollHeight + "px";
                    const questions = questionsOf();
                    const newOpts = [...(questions[qIdx].options || [])];
                    newOpts[optIdx] = e.target.value;
                    questions[qIdx] = { ...questions[qIdx], options: newOpts };
                    save(questions);
                  }}
                />
                {q.correctIndex === optIdx && <span className="quiz-option-badge"><Check size={12} aria-hidden="true" />Correcta</span>}
                {q.options.length > 2 && (
                  <button
                    type="button"
                    className="piece-btn piece-btn--delete"
                    onClick={() => removeOption(q, qIdx, optIdx)}
                    title="Eliminar opción"
                    aria-label={`Eliminar opción ${String.fromCharCode(65 + optIdx)} de la pregunta ${qIdx + 1}`}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              className="quiz-add-opt-btn"
              onClick={() => {
                const questions = questionsOf();
                const newOpts = [...(questions[qIdx].options || []), ""];
                questions[qIdx] = { ...questions[qIdx], options: newOpts };
                save(questions);
              }}
            >
              + Añadir opción
            </button>
          </div>
          {isQuestionIncomplete(q) && <span className="quiz-question-card__error"><AlertCircle size={13} aria-hidden="true" />Completa la pregunta y todas sus opciones</span>}
        </fieldset>
      ))}

      <button
        type="button"
        className="btn btn--secondary btn--sm quiz-add-question"
        onClick={() => {
          const newQ = [...(block.data?.questions || []), { question: "", options: ["", "", "", ""], correctIndex: 0 }];
          save(newQ);
        }}
      >
        + Añadir pregunta
      </button>
      {confirmDialog}
    </div>
  );
};

export default QuizBlockEditor;
