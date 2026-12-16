import React from "react";
import "./motion.css";

/** Los tres puntos de "escribiendo…". Solo decorativo: el lector de pantalla recibe el texto. */
const TypingDots = ({ label = "Escribiendo…" }) => (
  <span className="typing-dots" role="status" aria-label={label}>
    <i aria-hidden="true" />
    <i aria-hidden="true" />
    <i aria-hidden="true" />
  </span>
);

export default TypingDots;
