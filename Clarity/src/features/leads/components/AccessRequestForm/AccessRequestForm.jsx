import React from "react";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { Alert, Button, WizardStepper } from "@/components";
import { ACCESS_STEPS } from "../../constants/accessRequest";
import { useAccessRequestForm } from "../../hooks/useAccessRequestForm";
import { CompanyStep, InterestStep, PersonStep } from "./AccessRequestSteps";
import "./AccessRequestForm.css";

const STEP_VIEWS = [PersonStep, CompanyStep, InterestStep];

/** Formulario por pasos para que una empresa solicite acceso a Clarity Learning. */
const AccessRequestForm = () => {
  const form = useAccessRequestForm();
  const { values, step, isLastStep, status, sendError, setField, next, back } = form;
  const StepView = STEP_VIEWS[step];

  if (status === "sent") {
    return (
      <div className="access-form access-form--done" role="status">
        <CheckCircle2 className="access-form__done-icon" size={56} aria-hidden="true" />
        <h3 className="access-form__title">Solicitud recibida</h3>
        <p className="access-form__lead">
          Gracias, {values.name}. Le escribiremos a {values.email} para agendar una conversación con {values.company}.
        </p>
      </div>
    );
  }

  return (
    <form className="access-form" noValidate onSubmit={(event) => { event.preventDefault(); next(); }}>
      <h3 className="access-form__title">Solicitar acceso</h3>
      <WizardStepper steps={ACCESS_STEPS} currentStep={step} />
      <div className="access-form__progress">
        <p className="access-form__step">
          <span>Paso {step + 1} de {ACCESS_STEPS.length}</span>
          <strong>{ACCESS_STEPS[step].label}</strong>
        </p>
        <div className="access-form__bar" aria-hidden="true">
          {ACCESS_STEPS.map(({ label }, index) => <span key={label} className={index <= step ? "is-done" : undefined} />)}
        </div>
      </div>

      <div className="access-form__body">
        <StepView {...form} />
      </div>

      {/* Campo trampa: fuera de la vista y del teclado. Una persona nunca lo llena; un bot sí. */}
      <div className="access-form__trap" aria-hidden="true">
        <label>
          No llene este campo
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={values.website} onChange={(event) => setField("website", event.target.value)} />
        </label>
      </div>

      {status === "error" && <Alert variant="danger">{sendError}</Alert>}

      <div className="access-form__actions">
        {step > 0 && (
          <Button type="button" variant="outline" size="lg" iconLeft={<ArrowLeft size={18} />} onClick={back}>
            Atrás
          </Button>
        )}
        <Button type="submit" size="lg" loading={status === "sending"} iconRight={<ArrowRight size={18} />} className="access-form__next">
          {isLastStep ? "Enviar solicitud" : "Continuar"}
        </Button>
      </div>
    </form>
  );
};

export default AccessRequestForm;
