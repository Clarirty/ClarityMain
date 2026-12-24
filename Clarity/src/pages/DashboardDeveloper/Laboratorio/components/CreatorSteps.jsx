import React from "react";

const STEPS = ["Trabajador y cargo", "Habilidades", "Generar"];

/** Indicador de los tres pasos de «Crear examen». */
const CreatorSteps = ({ current }) => (
  <ol className="creator-steps">
    {STEPS.map((label, index) => (
      <li key={label} className={index + 1 === current ? "is-current" : index + 1 < current ? "is-done" : undefined} aria-current={index + 1 === current ? "step" : undefined}>
        <span aria-hidden="true">{index + 1}</span>
        {label}
      </li>
    ))}
  </ol>
);

export default CreatorSteps;
