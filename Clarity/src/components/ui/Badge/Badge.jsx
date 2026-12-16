import React from "react";
import "./Badge.css";

/**
 * Badge — indicador de estado/categoría.
 *
 * Antes era una cápsula rellena de color por variante (fondo + borde +
 * texto coloreado), que en un panel administrativo termina viéndose como
 * un adorno de producto de consumo, no como una tabla de datos seria.
 * Ahora el color vive solo en el punto; el texto es siempre gris oscuro
 * neutro — mismo patrón que usan Stripe/Linear/GitHub para columnas de
 * estado. `dot` se puede apagar solo para casos que ya no necesitan
 * indicador (excepcional; por defecto siempre se muestra).
 *
 * @param {string} variant - "primary" | "success" | "warning" | "danger" | "info" | "purple" | "neutral"
 * @param {boolean} dot    - Muestra el punto de color (true por defecto)
 */
const Badge = ({ children, variant = "neutral", dot = true, className = "", size, ...props }) => {
  // `size` se descarta a propósito: ya no existe una versión "sm" del badge
  // (sin cápsula no hay nada que achicar) y sin destructurarlo terminaba
  // esparcido como atributo inválido sobre el <span> del DOM.
  void size;
  const classes = ["badge", `badge--${variant}`, className].filter(Boolean).join(" ");

  return (
    <span className={classes} {...props}>
      {dot && <span className="badge__dot" aria-hidden="true" />}
      {children}
    </span>
  );
};

export default Badge;
