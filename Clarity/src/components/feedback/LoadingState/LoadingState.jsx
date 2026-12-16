import React from "react";
import Spinner from "../Spinner/Spinner";
import "./LoadingState.css";

/**
 * Estado de carga estándar: la bolita de la app con un texto debajo.
 * Úsalo en lugar de escribir solo "Cargando…" para que toda espera se vea igual.
 *
 * @param {string} label   - Qué se está cargando (también lo lee el lector de pantalla)
 * @param {string} size    - "sm" | "md" | "lg" (tamaño de la bolita)
 * @param {boolean} inline - true: sin caja ni altura mínima, para dentro de otro bloque
 */
const LoadingState = ({ label = "Cargando…", size = "lg", inline = false, className = "" }) => (
  <div className={["loading-state", inline && "loading-state--inline", className].filter(Boolean).join(" ")} role="status">
    <Spinner size={size} label={label} />
    <span>{label}</span>
  </div>
);

export default LoadingState;
