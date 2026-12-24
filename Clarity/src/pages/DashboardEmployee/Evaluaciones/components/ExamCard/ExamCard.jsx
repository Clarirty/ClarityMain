import React from "react";
import { Clock, LoaderCircle } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { loadSavedAnswers } from "../../services/examAnswers";
import "./ExamCard.css";

/** Examen diagnóstico pendiente: estado, fecha límite, cuánto toma (o por dónde vas) y el botón para empezar. */
const ExamCard = ({ exam, questionIds = [], onStart }) => {
  const saved = loadSavedAnswers(exam.id);
  const answered = questionIds.filter((id) => Number.isInteger(saved[id])).length;
  const started = answered > 0;
  return (
    <article className="exam-card">
      <div className="exam-card__top">
        <Badge variant={started ? "info" : "warning"} dot={false}>
          {started ? <LoaderCircle size={12} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
          {started ? "En curso" : "Pendiente"}
        </Badge>
        {exam.dueText && <span className="exam-card__due">{exam.dueText}</span>}
      </div>
      <h3 className="exam-card__title">{exam.title}</h3>
      {started ? (
        <>
          <p className="exam-card__meta">Vas en {answered} de {exam.totalQuestions}</p>
          <div className="exam-card__progress" aria-hidden="true"><i style={{ width: `${(answered / exam.totalQuestions) * 100}%` }} /></div>
        </>
      ) : (
        <p className="exam-card__meta">{exam.totalQuestions} situaciones · unos {exam.durationMinutes} minutos</p>
      )}
      <div className="exam-card__foot">
        <Button onClick={onStart}>{started ? "Continuar" : "Empezar"}</Button>
      </div>
    </article>
  );
};

export default ExamCard;
