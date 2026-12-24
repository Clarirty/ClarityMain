import React, { useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Button, WizardStepper } from "@/components/ui";
import { useToast } from "@/components/feedback";
import { AI_PROCESSING_NOTICE, CONTEXT_QUESTIONS } from "@/features/companyContext/questions";
import { useContextAnswers } from "../../hooks/useContextAnswers";
import QuestionField from "../QuestionField/QuestionField";
import "./ContextForm.css";

const STEPS = [{ label: "Negocio" }, { label: "Trabajo diario" }, { label: "Resumen" }];
const STEP_QUESTIONS = [CONTEXT_QUESTIONS.slice(0, 3), CONTEXT_QUESTIONS.slice(3)];

/**
 * Edición de la información de la empresa en tres pasos: negocio, trabajo diario
 * y resumen antes de guardar. El primer ingreso usa `ContextWizard` (una
 * pregunta por pantalla); ambos comparten `useContextAnswers` y `QuestionField`.
 */
const ContextForm = ({ initialData, submitLabel, onSubmit, onCancel, isSubmitting }) => {
  const toast = useToast();
  const answers = useContextAnswers(initialData);
  const [step, setStep] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const isSummary = step === STEPS.length - 1;

  const goTo = (next) => { setShowErrors(false); setStep(next); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSummary) {
      onSubmit(answers.buildPayload());
      return;
    }
    const questions = STEP_QUESTIONS[step];
    if (!questions.every(answers.isComplete)) {
      setShowErrors(true);
      toast.error("Completa las preguntas con el mínimo de caracteres indicado.");
      return;
    }
    // Redacta lo que haya cambiado desde la última vez (ver useContextAnswers).
    setIsPreparing(true);
    const results = await Promise.all(questions.map(answers.prepare));
    setIsPreparing(false);
    if (results.some((r) => !r.ok)) {
      toast.error("Revisa las respuestas marcadas.");
      return;
    }
    goTo(step + 1);
  };

  return (
    <div className="context-form">
      <WizardStepper steps={STEPS} currentStep={step} />
      <form className="context-form__card" onSubmit={handleSubmit} noValidate>
        <div className="context-form__body">
          {isSummary ? (
            <>
              {!answers.allComplete && (
                <div className="context-form__warning">
                  <TriangleAlert size={16} aria-hidden="true" />
                  <p><strong>Aún faltan respuestas</strong>Vuelve atrás para completarlas.</p>
                </div>
              )}
              <dl className="context-form__summary">
                {CONTEXT_QUESTIONS.map((question) => (
                  <div key={question.key}>
                    <dt>{question.title}</dt>
                    <dd>{answers.fields[question.key].text.trim() || "Sin responder"}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <>
              <p className="context-form__notice">{AI_PROCESSING_NOTICE}</p>
              {STEP_QUESTIONS[step].map((question) => (
                <QuestionField key={question.key} question={question} field={answers.fields[question.key]} answers={answers} showError={showErrors} />
              ))}
            </>
          )}
        </div>
        <div className="context-form__actions">
          {step === 0
            ? onCancel && <Button type="button" variant="secondary" onClick={onCancel} disabled={isPreparing}>Cancelar</Button>
            : <Button type="button" variant="secondary" onClick={() => goTo(step - 1)} disabled={isSubmitting || isPreparing}>Atrás</Button>}
          <Button type="submit" loading={isSubmitting || isPreparing} disabled={isSummary && !answers.allComplete}>
            {isSummary ? submitLabel : "Continuar"}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default ContextForm;
