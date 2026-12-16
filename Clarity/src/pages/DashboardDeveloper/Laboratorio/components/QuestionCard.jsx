import React from "react";
import { Check, Flag } from "lucide-react";
import { Button, Disclosure, Tag } from "@/components/ui";
import { DIFFICULTY } from "../utils/bankLabels";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

/**
 * Una pregunta del banco, pensada para revisarla: qué mide y con qué dificultad, el escenario, las opciones con la correcta
 * a la vista, la explicación a un clic y la marca de revisión. Una pregunta marcada se resalta con su motivo.
 */
const QuestionCard = ({ question, number, onFlag, flagging }) => {
  const difficulty = DIFFICULTY[question.difficulty];
  return (
    <li className={`question-card${question.flagged ? " question-card--flagged" : ""}`}>
      <header className="question-card__header">
        <span className="question-card__number" aria-label={`Pregunta ${number}`}>{number}</span>
        {difficulty && <Tag tone={difficulty.tone}>{difficulty.label}</Tag>}
        {question.facet && <span className="question-card__facet">{question.facet}</span>}
        {question.flagged && <Tag tone="warning" icon={<Flag size={12} />}>Marcada</Tag>}
      </header>

      <p className="question-card__text">{question.text}</p>

      <ol className="question-card__options">
        {question.options.map((option, index) => {
          const correct = index === question.correctIndex;
          return (
            <li key={option} className={correct ? "is-correct" : undefined}>
              <span className="question-card__letter" aria-hidden="true">{LETTERS[index]}</span>
              <span className="question-card__option-text">{option}</span>
              {correct && <Tag tone="success" icon={<Check size={12} />}>Correcta</Tag>}
            </li>
          );
        })}
      </ol>

      {question.flagged && question.flagReason && <p className="question-card__flag-reason"><strong>Motivo:</strong> {question.flagReason}</p>}

      <footer className="question-card__footer">
        {question.rationale ? <Disclosure variant="plain" title="Por qué es la correcta">{question.rationale}</Disclosure> : <span />}
        {!question.flagged && (
          <Button variant="ghost" size="sm" iconLeft={<Flag size={14} />} onClick={() => onFlag(question)} disabled={flagging}>Marcar para revisión</Button>
        )}
      </footer>
    </li>
  );
};

export default QuestionCard;
