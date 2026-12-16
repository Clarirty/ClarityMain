import React from "react";
import "./Skeleton.css";

/**
 * Skeleton - Marcador gris animado para un dato que todavía se está cargando.
 * Se usa en lugar de un spinner: la pantalla muestra su estructura completa y
 * solo los datos calculados aparecen como bloques.
 *
 * @param {string|number} width  - Ancho (px o CSS). Por defecto 100 %
 * @param {string|number} height - Alto (px o CSS). Por defecto una línea de texto
 * @param {string|number} radius - Radio del borde (px o CSS)
 */
const Skeleton = ({ width = "100%", height = "1em", radius, className = "" }) => (
  <span
    className={["skeleton", className].filter(Boolean).join(" ")}
    style={{ width, height, borderRadius: radius }}
    aria-hidden="true"
  />
);

export default Skeleton;
