import React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useDialog } from "@/hooks/useDialog";
import "./ChallengeShell.css";

/**
 * Estructura común de todo desafío: a pantalla completa, sin el menú del panel, para concentrar la atención. Arriba
 * salir, el avance y en qué parte va; debajo, una sola columna con lo que toque: portada, ejercicio o resultado.
 *
 * @param {{total: number, done: number}} segments - Avance dentro del intento
 * @param {string}  stepLabel - El avance en palabras ("Escena 2 de 3"), para el lector de pantalla
 * @param {string}  phase     - Nombre corto de la parte en la que va ("Portada", "Escena", "Resultado")
 * @param {node}    tag       - Etiqueta discreta en la barra (por ejemplo, "Vista previa")
 * @param {string}  exitLabel - Nombre del botón de salida
 * @param {boolean} wide      - Columna ancha (hoja de cálculo y tablero)
 */
const ChallengeShell = ({ label, segments, stepLabel, phase, tag, exitLabel = "Salir del desafío", trackLabel = "Avance del desafío", wide = false, children, onExit }) => {
  // Comparte el bloqueo de scroll de los diálogos (si no, al cerrar ambos a la vez la página queda fija) y atrapa el foco.
  const shellRef = useDialog(true, onExit, { closeOnEscape: false });
  const percent = segments.total ? Math.round((segments.done / segments.total) * 100) : 0;

  return createPortal(
    <div ref={shellRef} tabIndex={-1} className="challenge-full" data-ui="app" role="region" aria-label={label}>
      <header className="challenge-full__bar">
        <button type="button" className="challenge-full__exit" onClick={onExit} aria-label={exitLabel} title={exitLabel}>
          <X size={18} aria-hidden="true" />
        </button>
        <div className="challenge-full__track" role="progressbar" aria-label={trackLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={stepLabel}>
          <span style={{ width: `${percent}%` }} />
        </div>
        <span className="challenge-full__sr">{stepLabel}</span>
        {tag}
        <span className="challenge-full__phase">{phase}</span>
      </header>
      <main className="challenge-full__body">
        <div className={`challenge-full__column${wide ? " challenge-full__column--wide" : ""}`}>{children}</div>
      </main>
    </div>,
    document.body,
  );
};

export default ChallengeShell;
