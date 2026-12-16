import React from "react";
import "./Eyebrow.css";

/**
 * Eyebrow — rótulo corto en mayúsculas sobre un título (categoría de la sección).
 * En secciones oscuras (`.page-section--inverse`) cambia solo a cian suave.
 */
const Eyebrow = ({ children, as: Tag = "p", className = "" }) => (
  <Tag className={["eyebrow", className].filter(Boolean).join(" ")}>{children}</Tag>
);

export default Eyebrow;
