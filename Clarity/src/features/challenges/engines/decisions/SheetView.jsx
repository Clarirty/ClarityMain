import React, { useEffect, useRef, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { revealInside, useReducedMotion } from "../../motion/useReveal";

/**
 * Hoja de cálculo simulada: barra de fórmulas, letras de columna, números de fila y las celdas. La celda marcada
 * (la que mira el paso o la que cambió una decisión) se resalta; las celdas que cambian destellan una vez.
 */

const NUMERIC = /^[-+]?[\d.]+(,\d+)?%?$|^#/;
const letter = (index) => String.fromCharCode(65 + index);

/** Una celda que destella si apareció después de montar la hoja (es decir, si una decisión la cambió). */
const Cell = ({ parentMounted, className, ...props }) => {
  const [fresh] = useState(() => parentMounted.current);
  return <td className={fresh ? `${className} sheet__cell--changed` : className} {...props} />;
};

const SheetView = ({ sheet, marks = [], tone = "focus" }) => {
  const mounted = useRef(false);
  const scroller = useRef(null);
  const reduced = useReducedMotion();

  // La celda marcada siempre a la vista dentro de la hoja.
  const markKey = marks.join(",");
  useEffect(() => {
    // Al abrir, de una vez (sin animación); después, con desplazamiento suave.
    if (markKey) revealInside(scroller.current, ".sheet__cell--mark", reduced || !mounted.current);
  }, [markKey, tone, reduced]);
  useEffect(() => { mounted.current = true; }, []);

  const marked = new Set(marks);
  const selected = marks[0] || null;
  const selectedCell = selected ? sheet.rows[Number(selected.slice(1)) - 2]?.[selected.charCodeAt(0) - 65] : null;

  return (
    <div className="sheet">
      <div className="sheet__file">
        <FileSpreadsheet size={16} aria-hidden="true" />
        <span>{sheet.file}</span>
      </div>
      <div className="sheet__formula" aria-label="Barra de fórmulas">
        <span className="sheet__ref">{selected || ""}</span>
        <span className="sheet__fx" aria-hidden="true">fx</span>
        <span key={`${selected}:${selectedCell?.formula}:${selectedCell?.value}`} className="sheet__formula-text motion-rise">
          {selectedCell ? (selectedCell.formula || selectedCell.value) : ""}
        </span>
      </div>
      <div className="sheet__scroll" ref={scroller}>
        <table className="sheet__grid">
          <thead>
            <tr>
              <th className="sheet__corner" aria-hidden="true" />
              {sheet.header.map((_, column) => <th key={letter(column)} scope="col" className="sheet__col">{letter(column)}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr className="sheet__header-row">
              <th scope="row" className="sheet__row">1</th>
              {sheet.header.map((title, column) => <td key={letter(column)} className="sheet__cell sheet__cell--title">{title}</td>)}
            </tr>
            {sheet.rows.map((row, index) => (
              <tr key={index + 2}>
                <th scope="row" className="sheet__row">{index + 2}</th>
                {row.map((cell, column) => {
                  const ref = `${letter(column)}${index + 2}`;
                  const classes = [
                    "sheet__cell",
                    NUMERIC.test(cell.value) && "sheet__cell--number",
                    cell.value.startsWith("#") && "sheet__cell--error",
                    marked.has(ref) && `sheet__cell--mark sheet__cell--${tone}`,
                  ].filter(Boolean).join(" ");
                  // La llave incluye el valor: si cambia, la celda se vuelve a montar y destella.
                  return (
                    <Cell key={`${ref}:${cell.value}:${cell.formula || ""}`} parentMounted={mounted} className={classes} title={cell.formula || undefined}>
                      {cell.value}
                    </Cell>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default SheetView;
