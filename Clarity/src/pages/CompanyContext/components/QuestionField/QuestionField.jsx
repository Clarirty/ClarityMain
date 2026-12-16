import React from "react";
import { Check, ChevronDown } from "lucide-react";
import { Textarea } from "@/components/form";
import "./QuestionField.css";

/**
 * Una pregunta del cuestionario de empresa: ejemplo desplegable y campo de
 * texto con contador de mínimo. Recibe lo que devuelve `useContextAnswers`.
 *
 * @param {boolean} [hideHeader] - Oculta título y ayuda (el asistente ya los muestra como título del paso)
 */
const QuestionField = ({ question, field, answers, showError, hideHeader = false }) => {
  const length = field.text.trim().length;
  const reached = length >= question.min;
  const belowMinimum = showError && !reached;

  return (
    <div className="context-question">
      {!hideHeader && (
        <>
          <label className="context-question__label" htmlFor={`ctx-${question.key}`}>
            {question.label}
          </label>
          <p className="context-question__hint">{question.hint}</p>
        </>
      )}

      <button
        type="button"
        className="context-question__example-toggle"
        aria-expanded={field.example}
        onClick={() => answers.patch(question.key, { example: !field.example })}
      >
        {field.example ? "Ocultar ejemplo" : "Ver un ejemplo"}
        <ChevronDown size={14} className={field.example ? "context-question__chevron--open" : ""} />
      </button>
      {field.example && (
        <blockquote className="context-question__example">
          {question.example}
          <span>Es solo una guía: escribe con tus propias palabras.</span>
        </blockquote>
      )}

      <Textarea
        id={`ctx-${question.key}`}
        error={field.error || (belowMinimum ? `Escribe al menos ${question.min} caracteres.` : undefined)}
        rows={5}
        maxLength={1500}
        placeholder={question.placeholder}
        value={field.text}
        onChange={(e) => answers.changeText(question.key, e.target.value)}
        disabled={field.loading}
        fullWidth
      />

      <span className={`context-question__counter ${reached ? "context-question__counter--ok" : ""} ${belowMinimum ? "context-question__counter--error" : ""}`}>
        {reached ? <Check size={12} /> : null}
        {length} / {question.min} caracteres mínimo
      </span>
    </div>
  );
};

export default QuestionField;
