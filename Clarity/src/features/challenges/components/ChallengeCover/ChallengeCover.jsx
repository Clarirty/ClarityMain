import React from "react";
import { CheckCircle2 } from "lucide-react";
import "./ChallengeCover.css";

/**
 * Portada de un desafío: un dibujo mínimo de lo que se va a hacer (un chat, una hoja de cálculo o un tablero),
 * con el color de cada tipo. Es decorativa: el título y el formato van en el texto de la tarjeta.
 */
const Chat = () => (
  <div className="challenge-cover__chat">
    <span className="challenge-cover__bubble challenge-cover__bubble--them" style={{ "--w": "72%" }} />
    <span className="challenge-cover__bubble challenge-cover__bubble--me" style={{ "--w": "54%" }} />
    <span className="challenge-cover__bubble challenge-cover__bubble--them challenge-cover__bubble--typing"><i /><i /><i /></span>
  </div>
);

const Sheet = () => (
  <div className="challenge-cover__sheet">
    {Array.from({ length: 16 }, (_, index) => (
      <span
        key={index}
        className={[
          "challenge-cover__cell",
          index < 4 && "challenge-cover__cell--head",
          index === 9 && "challenge-cover__cell--focus",
        ].filter(Boolean).join(" ")}
      />
    ))}
  </div>
);

const BOARD = [3, 2, 1];
const Board = () => (
  <div className="challenge-cover__board">
    {BOARD.map((cards, column) => (
      <span key={column} className="challenge-cover__column">
        {Array.from({ length: cards }, (_, index) => (
          <span key={index} className={`challenge-cover__card${column === 1 && index === 0 ? " challenge-cover__card--focus" : ""}`} />
        ))}
      </span>
    ))}
  </div>
);

const ART = { chat: Chat, sheet: Sheet, board: Board };

const ChallengeCover = ({ cover, done = false, size = "md" }) => {
  const kind = ART[cover] ? cover : "chat";
  const Art = ART[kind];
  return (
    <div className={`challenge-cover challenge-cover--${kind} challenge-cover--${size}`} aria-hidden="true">
      <Art />
      {done && <span className="challenge-cover__done"><CheckCircle2 size={size === "sm" ? 16 : 22} /></span>}
    </div>
  );
};

export default ChallengeCover;
