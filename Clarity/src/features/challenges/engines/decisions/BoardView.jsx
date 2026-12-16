import React, { useEffect, useRef, useState } from "react";
import { Flag, KanbanSquare } from "lucide-react";
import { revealInside, useReducedMotion } from "../../motion/useReveal";

/**
 * Tablero de tareas simulado (Jira, Trello, Asana, Monday): columnas con su límite de trabajo en curso y
 * tarjetas con etiqueta, responsable, puntos y bandera. Las tarjetas que mueve una decisión entran animadas.
 */
/** Una tarjeta que entra animada si apareció después de montar el tablero (la movió o la creó una decisión). */
const Card = ({ parentMounted, className, ...props }) => {
  const [fresh] = useState(() => parentMounted.current);
  return <li className={fresh ? `${className} motion-rise` : className} {...props} />;
};

const BoardView = ({ board, marks = [], tone = "focus" }) => {
  const mounted = useRef(false);
  const scroller = useRef(null);
  const reduced = useReducedMotion();

  // La primera tarjeta marcada siempre a la vista dentro del tablero.
  const markKey = marks.join(",");
  useEffect(() => {
    // Al abrir, de una vez (sin animación); después, con desplazamiento suave.
    if (markKey) revealInside(scroller.current, ".board__card--mark", reduced || !mounted.current);
  }, [markKey, tone, reduced]);
  useEffect(() => { mounted.current = true; }, []);

  const marked = new Set(marks);

  return (
    <div className="board">
      <div className="sheet__file">
        <KanbanSquare size={16} aria-hidden="true" />
        <span>{board.file}</span>
      </div>
      <div className="board__columns" ref={scroller}>
        {board.columns.map((column) => {
          const cards = board.cards.filter((card) => card.column === column.id);
          const over = column.limit !== null && cards.length > column.limit;
          return (
            <section key={column.id} className="board__column" aria-label={`${column.title}: ${cards.length} tarjetas`}>
              <header className="board__column-head">
                <span className="board__column-title">{column.title}</span>
                <span className={`board__count${over ? " board__count--over" : ""}`}>
                  {column.limit !== null ? `${cards.length} / ${column.limit}` : cards.length}
                </span>
              </header>
              <ul className="board__cards">
                {cards.map((card) => (
                  <Card
                    // La llave incluye la columna: al moverse, la tarjeta entra animada en su nueva columna.
                    key={`${card.id}:${column.id}`}
                    parentMounted={mounted}
                    className={["board__card", marked.has(card.id) && `board__card--mark board__card--${tone}`].filter(Boolean).join(" ")}
                  >
                    <span className="board__card-title">{card.title}</span>
                    {card.flag && (
                      <span key={card.flag} className="board__flag motion-rise">
                        <Flag size={12} aria-hidden="true" />
                        {card.flag}
                      </span>
                    )}
                    <span className="board__card-meta">
                      {card.tag && <span className="board__tag">{card.tag}</span>}
                      {card.points !== null && <span className="board__points" title="Puntos de historia">{card.points}</span>}
                      {card.owner && <span className="board__owner" title="Responsable">{card.owner}</span>}
                    </span>
                  </Card>
                ))}
                {!cards.length && <li className="board__empty">Sin tarjetas</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default BoardView;
