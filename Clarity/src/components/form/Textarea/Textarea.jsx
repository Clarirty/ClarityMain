import React from "react";
import "../Input/Input.css";
import "./Textarea.css";

/**
 * Textarea — campo de texto multilínea, con el mismo look que Input.
 *
 * @param {string} label      - Etiqueta del campo
 * @param {string} error      - Mensaje de error (cambia el estilo a modo error)
 * @param {string} helperText - Texto de ayuda secundario
 * @param {boolean} fullWidth - Ocupa el 100% del contenedor
 */
const Textarea = ({ label, error, helperText, fullWidth, id, className = "", ...props }) => (
  <div className={`input-wrapper ${fullWidth ? "input-wrapper--full-width" : ""}`}>
    {label && (
      <label className="input-label" htmlFor={id}>
        {label}
      </label>
    )}
    <textarea id={id} className={["textarea-field", error && "textarea-field--error", className].filter(Boolean).join(" ")} {...props} />
    {(error || helperText) && <p className={error ? "input-error" : "input-helper"}>{error || helperText}</p>}
  </div>
);

export default Textarea;
