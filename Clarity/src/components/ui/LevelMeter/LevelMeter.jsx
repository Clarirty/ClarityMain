import React from "react";
import "./LevelMeter.css";

/**
 * Cuatro bloques que resumen un puntaje de 0 a 100: en color de aviso si no llega a la meta.
 *
 * @param {number} score
 * @param {number} [threshold=70]
 * @param {boolean} [showValue=true]  muestra el porcentaje al lado
 */
const LevelMeter = ({ score, threshold = 70, showValue = true }) => (
  <span className={`level-meter${score >= threshold ? "" : " is-low"}`}>
    {[0, 1, 2, 3].map(index => <i key={index} className={index < Math.ceil(score / 25) ? "is-on" : ""} aria-hidden="true" />)}
    {showValue && <b>{score}%</b>}
  </span>
);

export default LevelMeter;
