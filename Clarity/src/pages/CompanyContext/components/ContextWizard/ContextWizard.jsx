import React, { useState } from "react";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui";
import OnboardingShell from "../../../Onboarding/components/OnboardingShell";
import OnboardingStep from "../../../Onboarding/components/OnboardingStep";
import { AI_PROCESSING_NOTICE, CONTEXT_QUESTIONS } from "@/features/companyContext/questions";
import { useContextAnswers } from "../../hooks/useContextAnswers";
import QuestionField from "../QuestionField/QuestionField";
import "./ContextWizard.css";

// Bienvenida + una pantalla por pregunta.
const TOTAL_STEPS = CONTEXT_QUESTIONS.length + 1;

/**
 * Cuestionario de información de la empresa para el primer ingreso del
 * responsable, una pregunta por pantalla con el mismo marco que el onboarding
 * de empleados. No avanza hasta cumplir el mínimo de cada respuesta.
 */
const ContextWizard = ({ companyName, onSubmit, isSubmitting }) => {
  const answers = useContextAnswers();
  const [step, setStep] = useState(1);
  const [showError, setShowError] = useState(false);

  const goTo = (next) => {
    setShowError(false);
    setStep(next);
  };

  const question = CONTEXT_QUESTIONS[step - 2];
  const isLastQuestion = step === TOTAL_STEPS;

  const handleNext = async (e) => {
    e.preventDefault();
    if (!answers.isComplete(question)) {
      setShowError(true);
      return;
    }
    // Redacta la respuesta antes de avanzar (solo si cambió); si el texto no tiene contenido, se queda acá.
    const { ok, final } = await answers.prepare(question);
    if (!ok) return;

    // En la última pregunta se guarda todo (el estado aún no refleja la redacción recién hecha).
    if (isLastQuestion) onSubmit(answers.buildPayload({ [question.key]: final }));
    else goTo(step + 1);
  };

  return (
    <OnboardingShell step={step} totalSteps={TOTAL_STEPS} wide>
      <div className="context-wizard">
        {step === 1 && (
          <OnboardingStep
            key="welcome"
            icon={Building2}
            title={`Cuéntanos sobre ${companyName ?? "tu empresa"}`}
            description={`Con esta información diseñamos cursos y evaluaciones a la medida de tu equipo. Son ${CONTEXT_QUESTIONS.length} preguntas cortas: responde con tus propias palabras.`}
          >
            <p className="context-wizard__note context-wizard__note--welcome">{AI_PROCESSING_NOTICE}</p>
            <Button variant="primary" size="lg" fullWidth onClick={() => goTo(2)}>
              Comenzar
            </Button>
          </OnboardingStep>
        )}

        {question && (
          <OnboardingStep
            key={question.key}
            icon={question.icon}
            title={question.label}
            description={question.hint}
            onBack={() => goTo(step - 1)}
            onSubmit={handleNext}
          >
            <div className="context-wizard__field">
              <QuestionField question={question} field={answers.fields[question.key]} answers={answers} showError={showError} hideHeader />
            </div>
            {isLastQuestion && (
              <p className="context-wizard__note">Podrás revisar y editar toda esta información cuando quieras en «Empresa».</p>
            )}
            <Button type="submit" variant="primary" size="lg" fullWidth loading={answers.fields[question.key].loading || (isLastQuestion && isSubmitting)}>
              {isLastQuestion ? "Guardar y entrar a mi panel" : "Continuar"}
            </Button>
          </OnboardingStep>
        )}
      </div>
    </OnboardingShell>
  );
};

export default ContextWizard;
