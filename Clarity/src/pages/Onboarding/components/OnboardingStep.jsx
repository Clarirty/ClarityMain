import React from "react";
import { ArrowLeft } from "lucide-react";
import "../Onboarding.css";

/**
 * Un paso de onboarding: botón "Atrás", ícono (o `visual` propio, como el
 * avatar), título, descripción y el contenido del paso. Con `onSubmit` se
 * renderiza como formulario.
 *
 * @param {React.ElementType} [icon]  - Componente de lucide-react
 * @param {React.ReactNode} [visual]  - Reemplaza al ícono (p. ej. un Avatar)
 * @param {function} [onBack]
 * @param {function} [onSubmit]
 */
const OnboardingStep = ({ icon: Icon, visual, title, description, onBack, onSubmit, children }) => {
  const content = (
    <>
      {onBack && (
        <button type="button" className="onboarding-back" onClick={onBack}>
          <ArrowLeft size={15} />
          Atrás
        </button>
      )}
      {visual ??
        (Icon && (
          <div className="onboarding-icon">
            <Icon size={26} />
          </div>
        ))}
      <h1 className="onboarding-title">{title}</h1>
      {description && <p className="onboarding-description">{description}</p>}
      {children}
    </>
  );

  return onSubmit ? (
    <form className="onboarding-step" onSubmit={onSubmit} noValidate>
      {content}
    </form>
  ) : (
    <div className="onboarding-step">{content}</div>
  );
};

export default OnboardingStep;
