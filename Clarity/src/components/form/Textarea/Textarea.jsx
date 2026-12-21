import React, { useId } from "react";
import "../Input/Input.css";
import "./Textarea.css";

/**
 * Textarea — campo de texto multilínea, con el mismo look que Input.
 *
 * Genera su propio id (como Input) para que la etiqueta quede asociada al campo aunque quien lo usa no pase uno,
 * y enlaza el error o la ayuda con `aria-describedby` / `aria-invalid`.
 *
 * @param {string} label      - Etiqueta del campo
 * @param {string} error      - Mensaje de error (cambia el estilo a modo error)
 * @param {string} helperText - Texto de ayuda secundario
 * @param {boolean} fullWidth - Ocupa el 100% del contenedor
 */
const Textarea = ({ label, error, helperText, fullWidth, id, className = "", ...props }) => {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const messageId = `${fieldId}-message`;
  return (
    <div className={`input-wrapper ${fullWidth ? "input-wrapper--full-width" : ""}`}>
      {label && (
        <label className="input-label" htmlFor={fieldId}>
          {label}
        </label>
      )}
      <textarea
        {...props}
        id={fieldId}
        className={["textarea-field", error && "textarea-field--error", className].filter(Boolean).join(" ")}
        aria-invalid={error ? true : props["aria-invalid"]}
        aria-describedby={error || helperText ? messageId : props["aria-describedby"]}
      />
      {(error || helperText) && (
        <p id={messageId} className={error ? "input-error" : "input-helper"} role={error ? "alert" : undefined}>{error || helperText}</p>
      )}
    </div>
  );
};

export default Textarea;
