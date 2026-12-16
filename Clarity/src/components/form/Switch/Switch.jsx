import React from "react";
import "./Switch.css";

/**
 * Switch — Componente de toggle (encendido/apagado).
 *
 * @param {boolean} checked   - Estado actual del switch
 * @param {Function} onChange - Callback al cambiar de estado
 * @param {string} label      - Etiqueta opcional junto al switch
 * @param {string} size       - "sm" | "md" | "lg"
 * @param {boolean} disabled  - Deshabilita el switch
 */
const Switch = ({ checked, onChange, label, size = "md", disabled = false }) => {
  return (
    <label className={`switch-wrapper switch-wrapper--${size} ${disabled ? "switch--disabled" : ""}`}>
      {label && <span className="switch-label">{label}</span>}
      <div className="switch-toggle">
        <input type="checkbox" className="switch-input" checked={checked} onChange={onChange} disabled={disabled} />
        <span className="switch-slider"></span>
      </div>
    </label>
  );
};

export default Switch;
