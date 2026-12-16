import React, { useId } from "react";
import { Check, Minus } from "lucide-react";
import "./Checkbox.css";

/**
 * Checkbox — casilla estándar de la app (misma caja, colores y foco en todas las pantallas).
 * Sin `label` es solo la casilla (p. ej. en una tabla, con `aria-label`); con `label` es una fila clicable.
 * `ref` llega al <input> (sirve para marcarla como `indeterminate`). `onChange` recibe el evento del input.
 *
 * @param {React.ReactNode} [label]       - Puede llevar enlaces (se muestran subrayados)
 * @param {React.ReactNode} [description] - Texto secundario bajo la etiqueta
 * @param {string}          [error]       - Mensaje de error bajo la fila
 */
export default function Checkbox({ label, description, error, className = "", ref, ...inputProps }) {
  const errorId = useId();
  const box = (
    <span className="checkbox">
      <input
        type="checkbox"
        className="checkbox__input"
        ref={ref}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      <span className="checkbox__box" aria-hidden="true">
        <Check className="checkbox__check" size={13} strokeWidth={3} />
        <Minus className="checkbox__dash" size={13} strokeWidth={3} />
      </span>
    </span>
  );
  if (!label) return className ? <span className={className}>{box}</span> : box;
  const row = (
    <label className={["checkbox-field", inputProps.disabled && "is-disabled", error && "has-error", !error && className].filter(Boolean).join(" ")}>
      {box}
      <span className="checkbox-field__text">
        <span>{label}</span>
        {description && <small>{description}</small>}
      </span>
    </label>
  );
  if (!error) return row;
  return (
    <div className={className || undefined}>
      {row}
      <p id={errorId} className="checkbox-field__error">{error}</p>
    </div>
  );
}
