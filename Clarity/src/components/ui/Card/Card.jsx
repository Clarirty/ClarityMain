import React from "react";
import "./Card.css";

/**
 * Componente Card – contenedor de contenido
 *
 * @param {string}  variant  - "default" | "glass" | "elevated" | "outlined"
 * @param {boolean} hoverable - Añade efecto hover interactivo
 * @param {string}  padding   - "none" | "sm" | "md" | "lg"
 */
const Card = ({
  children,
  variant = "default",
  hoverable = false,
  padding = "md",
  className = "",
  ...props
}) => {
  const classes = [
    "card",
    `card--${variant}`,
    `card--pad-${padding}`,
    hoverable && "card--hoverable",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} {...props}>
      {children}
    </div>
  );
};

/** Sub-componente opcional para el header de la Card */
Card.Header = function CardHeader({ children, className = "", ...props }) {
  return (
    <div className={["card__header", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </div>
  );
};

/** Sub-componente opcional para el body de la Card */
Card.Body = function CardBody({ children, className = "", ...props }) {
  return (
    <div className={["card__body", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </div>
  );
};

/** Sub-componente opcional para el footer de la Card */
Card.Footer = function CardFooter({ children, className = "", ...props }) {
  return (
    <div className={["card__footer", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </div>
  );
};

export default Card;
