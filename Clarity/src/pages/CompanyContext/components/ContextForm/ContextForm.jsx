import React, { useState } from "react";
import { Button } from "@/components/ui";
import { useToast } from "@/components/feedback";
import { AI_PROCESSING_NOTICE, CONTEXT_QUESTIONS } from "@/features/companyContext/questions";
import { useContextAnswers } from "../../hooks/useContextAnswers";
import QuestionField from "../QuestionField/QuestionField";
import "./ContextForm.css";

/**
 * Formulario con todas las preguntas en una sola página, para editar la
 * información de la empresa desde "Información de la empresa". El primer
 * ingreso usa `ContextWizard` (una pregunta por pantalla); ambos comparten
 * `useContextAnswers` y `QuestionField`.
 */
const ContextForm = ({ initialData, submitLabel, onSubmit, onCancel, isSubmitting }) => {
  const toast = useToast();
  const answers = useContextAnswers(initialData);
  const [showErrors, setShowErrors] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!answers.allComplete) {
      setShowErrors(true);
      toast.error("Completa todas las preguntas con el mínimo de caracteres indicado.");
      return;
    }

    // Redacta lo que haya cambiado desde la última vez (ver useContextAnswers).
    setIsPreparing(true);
    const results = await Promise.all(CONTEXT_QUESTIONS.map(answers.prepare));
    setIsPreparing(false);
    if (results.some((r) => !r.ok)) {
      toast.error("Revisa las respuestas marcadas.");
      return;
    }
    onSubmit(answers.buildPayload(Object.fromEntries(CONTEXT_QUESTIONS.map((q, i) => [q.key, results[i].final]))));
  };

  return (
    <form className="context-form" onSubmit={handleSubmit} noValidate>
      <p className="context-form__notice">{AI_PROCESSING_NOTICE}</p>

      {CONTEXT_QUESTIONS.map((question) => (
        <QuestionField key={question.key} question={question} field={answers.fields[question.key]} answers={answers} showError={showErrors} />
      ))}

      <div className="context-form__actions">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={isSubmitting || isPreparing}>
            Cancelar
          </Button>
        )}
        <Button type="submit" variant="primary" loading={isSubmitting || isPreparing}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
};

export default ContextForm;
