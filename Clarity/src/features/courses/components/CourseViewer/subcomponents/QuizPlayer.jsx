import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui";
import { Alert } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";
import "./QuizPlayer.css";

/**
 * QuizPlayer — todas las preguntas del quiz en una sola página, se revisan de una vez.
 *
 * Dos modos: con `onGrade` (quien estudia un curso) las respuestas se mandan al servidor, que las califica y
 * responde qué preguntas acertó: el curso ni siquiera trae las respuestas correctas, y al no aprobar no dice
 * cuáles fallaste. Sin `onGrade` (vista previa de quien crea o revisa el curso) se califica aquí con `correctIndex`.
 *
 * @param {Object} quizData - { questions: [{ question, options: [], correctIndex? }] }
 * @param {Function} onGrade - Opcional: async (respuestas) => { correct, total, percentage, passed, results }
 * @param {Function} onComplete - Opcional: ({ passed }) al finalizar el quiz
 * @param {Element} actionsNode - Opcional: pie de la lección donde va el botón principal
 */
// Porcentaje mínimo para aprobar (el servidor usa el mismo: QUIZ_PASS_PERCENT).
const PASS_PERCENT = 70;

const QuizPlayer = ({ quizData = {}, onComplete, onGrade, actionsNode }) => {
  // Sin preguntas no hay nada que evaluar.
  const questions = Array.isArray(quizData.questions) ? quizData.questions : [];
  const [answers, setAnswers] = useState({});
  const [outcome, setOutcome] = useState(null);
  const [gradeError, setGradeError] = useState("");
  // El resultado se pinta arriba y el botón está al pie: se lleva la vista y el foco hasta él.
  const bannerRef = useRef(null);
  useEffect(() => {
    if (!outcome) return;
    bannerRef.current?.scrollIntoView?.({ block: "nearest" });
    bannerRef.current?.focus({ preventScroll: true });
  }, [outcome]);
  const { run, busy: isGrading } = useInFlight();
  const baseId = useId();
  const total = questions.length;

  if (total === 0) {
    return (
      <Alert variant="info" title="Este cuestionario aún no tiene preguntas">
        Quien creó el curso todavía no las agregó. Puedes continuar con el resto del contenido.
      </Alert>
    );
  }

  const percentOf = correct => Math.round((correct / total) * 100);
  const needed = Array.from({ length: total + 1 }, (_, count) => count).find(count => percentOf(count) >= PASS_PERCENT);
  const complete = questions.every((_, index) => answers[index] !== undefined);

  // Al revisar: el servidor califica (modo curso) o se califica aquí (vista previa).
  const review = () => run(async () => {
    if (!onGrade) {
      const results = questions.map((question, index) => answers[index] === question.correctIndex);
      const correct = results.filter(Boolean).length;
      const passed = percentOf(correct) >= PASS_PERCENT;
      setOutcome({ correct, passed, results });
      onComplete?.({ passed });
      return;
    }
    setGradeError("");
    try {
      const result = await onGrade(questions.map((_, index) => answers[index]));
      setOutcome(result);
      onComplete?.({ passed: result.passed });
    } catch (cause) {
      setGradeError(cause.message || "No pudimos calificar tu evaluación. Inténtalo de nuevo.");
    }
  }, "grade");

  const restart = () => {
    setAnswers({});
    setOutcome(null);
    setGradeError("");
  };

  const action = !outcome
    ? <Button onClick={review} loading={isGrading} disabled={!complete}>Revisar respuestas</Button>
    : !outcome.passed && <Button onClick={restart}>Reintentar</Button>;

  return (
    <div className="quiz-player">
      <p className="quiz-player__intro">
        {total} {total === 1 ? "pregunta" : "preguntas"}. Apruebas con {needed === total ? `${total === 1 ? "la respuesta correcta" : `las ${total} correctas`}` : `al menos ${needed} correctas`}.
      </p>

      {outcome && (
        <div ref={bannerRef} tabIndex={-1} className={`quiz-player__banner quiz-player__banner--${outcome.passed ? "passed" : "failed"}`} role="status">
          {outcome.passed ? <CircleCheck size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}
          <div>
            {/* Al no aprobar, el servidor no dice cuántas acertaste (con eso se podría deducir la clave a base de intentos). */}
            <strong>
              {outcome.correct !== undefined && (outcome.passed || !onGrade) ? `${outcome.correct} de ${total} · ` : ""}
              {outcome.passed ? "aprobaste" : outcome.correct !== undefined && !onGrade ? "aún no apruebas" : "Aún no apruebas"}
            </strong>
            <span>
              {outcome.passed
                ? "Ya puedes seguir con el curso."
                : `Necesitas al menos ${PASS_PERCENT}% de respuestas correctas. Repasa y vuelve a intentarlo.${outcome.results ? "" : " Cuando apruebes verás cuáles respondiste bien."}`}
            </span>
          </div>
          {!outcome.passed && <Button size="sm" variant="secondary" onClick={restart}>Reintentar</Button>}
        </div>
      )}

      {questions.map((question, qIndex) => (
        <div key={qIndex} className="quiz-player__question">
          <p id={`${baseId}-${qIndex}`}>{qIndex + 1}. {question.question}</p>
          <div className="quiz-player__options" role="radiogroup" aria-labelledby={`${baseId}-${qIndex}`}>
            {(question.options || []).map((option, optionIndex) => {
              const selected = answers[qIndex] === optionIndex;
              const verdict = selected ? outcome?.results?.[qIndex] : undefined;
              const tone = verdict === undefined ? "" : verdict ? " is-correct" : " is-incorrect";
              return (
                <button
                  key={optionIndex} type="button" role="radio" aria-checked={selected}
                  disabled={Boolean(outcome) || isGrading}
                  className={`quiz-option-card${selected ? " option-state--selected" : ""}${tone}`}
                  onClick={() => setAnswers(previous => ({ ...previous, [qIndex]: optionIndex }))}
                >
                  <span className="quiz-option-radio" aria-hidden="true" />
                  <span className="quiz-option-label">{option}</span>
                  {tone && <span className="quiz-option-verdict">{verdict ? "Correcta" : "Incorrecta"}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {gradeError && <Alert variant="danger">{gradeError}</Alert>}
      {action && (actionsNode ? createPortal(action, actionsNode) : <div className="quiz-player__actions">{action}</div>)}
    </div>
  );
};

export default QuizPlayer;
