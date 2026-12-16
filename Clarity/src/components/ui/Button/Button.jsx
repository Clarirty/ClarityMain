import React from "react";
import "./Button.css";

/**
 * Button — Componente global para botones interactivos.
 *
 * @param {node} children     - Contenido o texto del botón
 * @param {string} variant    - "primary" | "secondary" | "outline" | "ghost" | "danger"
 * @param {string} size       - "sm" | "md" | "lg"
 * @param {boolean} loading   - Muestra un spinner y deshabilita el botón si es true
 * @param {boolean} disabled  - Deshabilita el botón
 * @param {boolean} fullWidth - Hace que el botón ocupe el 100% del ancho contenedor
 * @param {node} iconLeft     - Icono renderizado a la izquierda del texto
 * @param {node} iconRight    - Icono renderizado a la derecha del texto
 * @param {elementType} as    - Componente o tag HTML para renderizar (por defecto "button")
 */
const Button = ({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  fullWidth = false,
  iconLeft,
  iconRight,
  as = "button",
  className = "",
  ...props
}) => {
  const Component = as;
  const classes = [
    "btn",
    `btn--${variant}`,
    `btn--${size}`,
    loading && "btn--loading",
    fullWidth && "btn--full",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Component className={classes} disabled={disabled || loading} {...props}>
      {loading && <span className="btn__spinner" />}
      {!loading && iconLeft && <span className="btn__icon">{iconLeft}</span>}
      <span className="btn__label">{children}</span>
      {!loading && iconRight && <span className="btn__icon">{iconRight}</span>}
    </Component>
  );
};

export default Button;
