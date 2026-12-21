import React, { useId } from "react";
import "./Input.css";

/**
 * Input — Campo de texto estándar para formularios.
 *
 * @param {string} label      - Etiqueta del campo
 * @param {string} error      - Mensaje de error (cambia el estilo a modo error)
 * @param {string} helperText - Texto de ayuda secundario
 * @param {node} iconLeft     - Icono a la izquierda
 * @param {node} iconRight    - Icono a la derecha
 * @param {string} size       - "sm" | "md" | "lg"
 * @param {boolean} fullWidth - Ocupa el 100% del contenedor
 */
const Input = ({ label, error, helperText, iconLeft, iconRight, size = "md", fullWidth, ...props }) => {
  const generatedId = useId();
  const inputId = props.id || generatedId;
  const messageId = `${inputId}-message`;
  const fieldClasses = [
    "input-field",
    `input-field--${size}`,
    error && "input-field--error",
    // Sin estas dos clases el ícono (posicionado absoluto) queda flotando
    // sobre el propio padding del <input> — el texto arranca debajo suyo en
    // vez de después. `.input-field--icon-left/right` en Input.css son las
    // que corren ese padding; antes nunca se aplicaban.
    iconLeft && "input-field--icon-left",
    iconRight && "input-field--icon-right",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`input-wrapper ${fullWidth ? "input-wrapper--full-width" : ""}`}>
      {label && <label className="input-label" htmlFor={inputId}>{label}</label>}
      <div className={fieldClasses}>
        {iconLeft && <span className="input-icon input-icon--left">{iconLeft}</span>}
        <input {...props} id={inputId} aria-invalid={error ? true : props["aria-invalid"]} aria-describedby={error || helperText ? messageId : props['aria-describedby']} />
        {iconRight && <span className="input-icon input-icon--right">{iconRight}</span>}
      </div>
      {(error || helperText) && (
        <p id={messageId} className={error ? "input-error" : "input-helper"} role={error ? "alert" : undefined}>{error || helperText}</p>
      )}
    </div>
  );
};

export default Input;
