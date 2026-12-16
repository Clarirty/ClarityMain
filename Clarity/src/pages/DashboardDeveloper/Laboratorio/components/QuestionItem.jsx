import React from "react";
import { Button } from "@/components/ui";
import { Select } from "@/components/form";
import { Trash2 } from "lucide-react";

/**
 * Pregunta editable del examen: competencia, texto, opciones, respuesta
 * correcta y la explicación que luego se usa en los informes.
 */
export const QuestionItem = ({
  question,
  qIdx,
  taxonomyList = [],
  resolvedDataSkills = [],
  onQuestionChange,
  onOptionChange,
  onDeleteQuestion
}) => {
  const skillId = question.skill_id || question.skillId;
  const correctIdx = question.correct_index ?? question.correctIndex ?? 0;
  const skillChoices = resolvedDataSkills.length > 0 ? resolvedDataSkills : taxonomyList;

  return (
    <div className="exam-question-card">
      <div className="q-card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span className="q-number">Pregunta #{qIdx + 1}</span>
          <Select
            className="q-skill-select-inline"
            ariaLabel={`Competencia de la pregunta ${qIdx + 1}`}
            value={skillId || ''}
            placeholder="Elige la competencia"
            onChange={(value) => {
              const selected = skillChoices.find(t => t.id === value);
              onQuestionChange(qIdx, "skill_id", value);
              if (selected) onQuestionChange(qIdx, "skill_name", selected.skill);
            }}
            options={skillChoices.map(t => ({ value: t.id, label: `${t.skill}${t.categoryName || t.category ? ` (${t.categoryName || t.category})` : ''}` }))}
          />
        </div>

        {onDeleteQuestion && (
          <Button
            variant="outline"
            size="sm"
            className="btn-delete-q"
            onClick={() => onDeleteQuestion(qIdx)}
            iconLeft={<Trash2 size={15} />}
          >
            Eliminar
          </Button>
        )}
      </div>

      <div className="q-field-group">
        <label className="q-field-label" htmlFor={`q-text-${qIdx}`}>Texto de la pregunta</label>
        <textarea
          id={`q-text-${qIdx}`}
          className="q-textarea-input"
          value={question.question || ''}
          onChange={(e) => onQuestionChange(qIdx, "question", e.target.value)}
          placeholder="Escribe la situación y la pregunta..."
          rows={3}
        />
      </div>

      <div className="q-options-grid" style={{ marginTop: "12px" }}>
        {(question.options || []).map((opt, optIdx) => (
          <div key={optIdx} className="q-option-edit-row">
            <span className="opt-letter">{String.fromCharCode(65 + optIdx)}</span>
            <textarea
              className="opt-textarea-input"
              aria-label={`Opción ${String.fromCharCode(65 + optIdx)} de la pregunta ${qIdx + 1}`}
              value={opt || ''}
              onChange={(e) => onOptionChange(qIdx, optIdx, e.target.value)}
              placeholder={`Opción ${String.fromCharCode(65 + optIdx)}...`}
              rows={2}
            />
            <button
              type="button"
              className={`btn-correct-radio ${correctIdx === optIdx ? "active" : ""}`}
              onClick={() => onQuestionChange(qIdx, "correct_index", optIdx)}
              aria-pressed={correctIdx === optIdx}
              title="Marcar como opción correcta"
            >
              {correctIdx === optIdx ? "Correcta" : "Marcar"}
            </button>
          </div>
        ))}
      </div>

      <div className="q-field-group" style={{ marginTop: "12px" }}>
        <label className="q-field-label" htmlFor={`q-why-${qIdx}`}>Por qué es la mejor respuesta</label>
        <textarea
          id={`q-why-${qIdx}`}
          className="q-textarea-input"
          value={question.rationale || ''}
          onChange={(e) => onQuestionChange(qIdx, "rationale", e.target.value)}
          placeholder="Explicación breve que aparece en el informe cuando la persona falla."
          rows={2}
        />
      </div>
    </div>
  );
};
