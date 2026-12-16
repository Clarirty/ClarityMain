import React from "react";
import "./Spinner.css";

/**
 * Componente Spinner – indicador de carga
 *
 * @param {string} size    - "sm" | "md" | "lg"
 * @param {string} color   - "primary" | "white" | "muted"
 * @param {string} label   - Texto accesible (sr-only)
 */
const Spinner = ({ size = "md", color = "primary", label = "Cargando...", className = "" }) => {
  const classes = ["spinner", `spinner--${size}`, `spinner--${color}`, className]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
    </span>
  );
};

export default Spinner;
