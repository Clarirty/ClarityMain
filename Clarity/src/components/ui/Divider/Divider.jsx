import React from "react";
import "./Divider.css";

/**
 * Componente Divider – separador visual
 *
 * @param {string}          orientation - "horizontal" | "vertical"
 * @param {React.ReactNode} label       - Texto opcional centrado en el divisor
 */
const Divider = ({ orientation = "horizontal", label, className = "", ...props }) => {
  const classes = [
    "divider",
    `divider--${orientation}`,
    label && "divider--labeled",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} role="separator" {...props}>
      {label && <span className="divider__label">{label}</span>}
    </div>
  );
};

export default Divider;
