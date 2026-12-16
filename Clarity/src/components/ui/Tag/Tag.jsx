import React from "react";
import "./Tag.css";

/**
 * Tag — etiqueta en cápsula para clasificar un dato (competencia, dificultad, tipo de banco).
 * A diferencia de `Badge` (punto de color + texto, para ESTADOS en tablas), el Tag lleva fondo propio y sirve para
 * agrupar varias etiquetas en una fila.
 *
 * @param {"neutral"|"accent"|"success"|"warning"|"danger"|"info"} [tone="neutral"]
 * @param {React.ReactNode} [icon] - icono pequeño antes del texto
 */
const Tag = ({ children, tone = "neutral", icon, className = "", ...props }) => (
  <span className={["tag", `tag--${tone}`, className].filter(Boolean).join(" ")} {...props}>
    {icon}
    {children}
  </span>
);

export default Tag;
