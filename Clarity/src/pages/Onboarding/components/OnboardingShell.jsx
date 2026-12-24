import React from "react";
import "../Onboarding.css";

/**
 * Marco común de los onboardings (empleado y empresa): fondo, barra de
 * progreso "Paso X de N" y el área del paso actual.
 *
 * @param {number} step       - Paso actual (desde 1)
 * @param {number} totalSteps
 * @param {boolean} [wide]    - Más ancho, para pasos con texto largo
 */
const OnboardingShell = ({ step, totalSteps, wide = false, children }) => (
  <div className="onboarding-page theme-light">
    <div className="onboarding-orb onboarding-orb--a" aria-hidden="true" />
    <div className="onboarding-orb onboarding-orb--b" aria-hidden="true" />
    <img src="/assets/logo/logo-horizontal-light.svg" alt="Clarity Learning" className="onboarding-brand" />

    <div className={["onboarding-shell", wide && "onboarding-shell--wide"].filter(Boolean).join(" ")}>
      <div className="onboarding-progress">
        <span className="onboarding-progress-label">
          Paso {step} de {totalSteps}
        </span>
        <div className="onboarding-progress-track">
          <div className="onboarding-progress-fill" style={{ width: `${(step / totalSteps) * 100}%` }} />
        </div>
      </div>

      <div className="onboarding-content">{children}</div>
    </div>
  </div>
);

export default OnboardingShell;
