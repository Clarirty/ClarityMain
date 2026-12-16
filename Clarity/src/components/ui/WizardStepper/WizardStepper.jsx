import React from "react";
import { Check } from "lucide-react";
import "./WizardStepper.css";

/**
 * WizardStepper — Indicador visual de progreso para wizards multi-paso.
 * Reutilizable en cualquier flujo que requiera pasos guiados.
 *
 * @param {Array<{label: string}>} steps    - Definición de cada paso
 * @param {number} currentStep              - Índice del paso activo (0-based)
 */
const WizardStepper = ({ steps, currentStep, orientation = "horizontal" }) => {
  return (
    <nav
      className={`wizard-stepper wizard-stepper--${orientation}`}
      role="tablist"
      aria-label="Progreso del formulario"
    >
      {steps.map((step, index) => {
        const isCompleted = index < currentStep;
        const isActive    = index === currentStep;

        return (
          <React.Fragment key={step.label}>
            <div
              className={`wizard-step ${isActive ? "wizard-step--active" : ""} ${isCompleted ? "wizard-step--completed" : ""}`}
              role="tab"
              aria-selected={isActive}
              aria-label={`Paso ${index + 1}: ${step.label}${isCompleted ? " (completado)" : ""}`}
            >
              <div className="wizard-step__bubble">
                {isCompleted ? (
                  <Check size={14} strokeWidth={3} />
                ) : (
                  <span>{index + 1}</span>
                )}
              </div>
              <span className="wizard-step__label">{step.label}</span>
            </div>

            {/* Línea conectora entre pasos */}
            {index < steps.length - 1 && (
              <div
                className={`wizard-connector ${isCompleted ? "wizard-connector--filled" : ""}`}
                aria-hidden="true"
              />
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};

export default WizardStepper;
