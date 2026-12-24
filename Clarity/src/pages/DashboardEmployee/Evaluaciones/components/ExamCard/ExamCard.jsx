import React from "react";
import { Badge, Button } from "@/components/ui";
import "./ExamCard.css";

/** Examen diagnóstico pendiente: estado, fecha límite, cuánto toma y el botón para empezar. */
const ExamCard = ({ exam, onStart }) => {
  const isAvailable = exam.status === "available";
  return (
    <article className="exam-card">
      <div className="exam-card__top">
        <Badge variant={isAvailable ? "warning" : "neutral"}>{isAvailable ? "Pendiente" : "Programado"}</Badge>
        {exam.dueText && <span className="exam-card__due">{exam.dueText}</span>}
      </div>
      <h3 className="exam-card__title">{exam.title}</h3>
      <p className="exam-card__meta">{exam.totalQuestions} preguntas · unos {exam.durationMinutes} minutos</p>
      <p className="exam-card__description">{exam.description}</p>
      {exam.competencies.length > 0 && (
        <ul className="exam-card__competencies" aria-label="Competencias evaluadas">
          {exam.competencies.map((comp) => <li key={comp}>{comp}</li>)}
        </ul>
      )}
      <div className="exam-card__foot">
        <Button onClick={isAvailable ? onStart : undefined} disabled={!isAvailable}>
          {isAvailable ? "Empezar" : `Disponible el ${exam.nextScheduledDate}`}
        </Button>
      </div>
    </article>
  );
};

export default ExamCard;
