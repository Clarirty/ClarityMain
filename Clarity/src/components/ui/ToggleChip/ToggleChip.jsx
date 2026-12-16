import React from "react";
import { Check } from "lucide-react";
import "./ToggleChip.css";

/**
 * ToggleChip — cápsula que se marca y desmarca (selección múltiple de opciones cortas).
 * A diferencia de `Tag`, que solo muestra un dato, este es un botón.
 *
 * @param {boolean}  selected
 * @param {Function} onToggle
 */
const ToggleChip = ({ selected = false, onToggle, children, className = "", ...props }) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onToggle}
    className={["toggle-chip", selected && "toggle-chip--selected", className].filter(Boolean).join(" ")}
    {...props}
  >
    {selected && <Check size={14} strokeWidth={3} aria-hidden="true" />}
    {children}
  </button>
);

export default ToggleChip;
