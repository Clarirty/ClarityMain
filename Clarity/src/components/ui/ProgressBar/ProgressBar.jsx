import React from "react";
import "./ProgressBar.css";

/**
 * ProgressBar — Barra de progreso reutilizable del sistema de diseño.
 *
 * @param {number}  value    - Valor actual (0-100)
 * @param {string}  size     - Tamaño: "sm" (8px) | "md" (12px) | "lg" (16px)
 * @param {string}  variant  - Color: "primary" | "success" | "warning" | "danger"
 * @param {boolean} showLabel - Muestra el porcentaje encima de la barra
 * @param {string}  className - Clases CSS adicionales
 */
const ProgressBar = ({
  value = 0,
  size = "sm",
  variant = "primary",
  showLabel = false,
  className = ""
}) => {
  const clampedValue = Math.min(100, Math.max(0, value));

  return (
    <div className={`progress-bar-wrapper ${className}`}>
      {showLabel && (
        <span className="progress-bar__label">{clampedValue}%</span>
      )}
      <div className={`progress-bar progress-bar--${size}`}>
        <div
          className={`progress-bar__fill progress-bar__fill--${variant}`}
          style={{ width: `${clampedValue}%` }}
          role="progressbar"
          aria-valuenow={clampedValue}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
    </div>
  );
};

export default ProgressBar;
