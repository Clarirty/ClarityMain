import React from "react";
import "./InlineEmpty.css";

/**
 * InlineEmpty — fila compacta de "no hay nada": ícono chico + una línea de
 * texto. Para usar dentro de una sección ya angosta (un panel deslizante,
 * una tarjeta) — a diferencia de <EmptyState>, pensado para una sección
 * grande del dashboard (ícono de 64px, min-height de 200px), que ahí se ve
 * como un cuadro vacío enorme sin ningún propósito.
 *
 * @param {React.ReactNode} icon
 */
const InlineEmpty = ({ icon, children, className = "" }) => (
  <p className={["inline-empty", className].filter(Boolean).join(" ")}>
    {icon}
    {children}
  </p>
);

export default InlineEmpty;
