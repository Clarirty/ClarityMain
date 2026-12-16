import React from "react";
import "./Viewfinder.css";

/**
 * Viewfinder — enmarca su contenido con las esquinas cian del visor del logo.
 * Úsese con moderación: para destacar un solo elemento por pantalla.
 */
const Viewfinder = ({ children, className = "" }) => (
  <div className={["viewfinder", className].filter(Boolean).join(" ")}>
    {["tl", "tr", "bl", "br"].map((corner) => (
      <span key={corner} className={`viewfinder__corner viewfinder__corner--${corner}`} aria-hidden="true" />
    ))}
    {children}
  </div>
);

export default Viewfinder;
