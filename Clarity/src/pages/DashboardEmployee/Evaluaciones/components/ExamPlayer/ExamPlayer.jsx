import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Info } from "lucide-react";
import { Button } from "@/components/ui";
import { Alert } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";
import { submitExam } from "../../services/evaluacionesService";
import "./ExamPlayer.css";

const storageKey = examId => `clarity_exam_answers:${examId}`;

function loadSavedAnswers(examId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(examId)) || '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

const barTone = percentage => (percentage >= 80 ? 'high' : percentage >= 50 ? 'mid' : 'low');

/**
 * ExamPlayer: una pregunta por pantalla, con resumen y confirmación antes de
 * enviar. Las respuestas se guardan en la pestaña por si se cierra sin querer.
 *
 * @param {Object}   exam       - { id, version, jobTitle, questions: [{ id, question, options }] }
 * @param {Function} onFinished - Se llama al terminar de ver el resultado.
 * @param {Function} onCancel   - Salir sin enviar; el progreso queda guardado.
 */
const ExamPlayer = ({ exam, onFinished, onCancel }) => {
  const [answers, setAnswers] = useState(() => loadSavedAnswers(exam.id));
  const [index, setIndex] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  // El envío es de una sola vez: un segundo clic mientras el primero está en curso se ignora.
  const { run, busy: isSubmitting } = useInFlight();
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const total = exam.questions.length;
  const answeredCount = useMemo(() => exam.questions.filter(question => Number.isInteger(answers[question.id])).length, [answers, exam.questions]);
  const question = exam.questions[index];

  useEffect(() => {
    try { sessionStorage.setItem(storageKey(exam.id), JSON.stringify(answers)); } catch { /* El progreso local es solo una comodidad. */ }
  }, [answers, exam.id]);

  const choose = optionIndex => setAnswers(previous => ({ ...previous, [question.id]: optionIndex }));

  function handleSubmit() {
    if (answeredCount < total) return undefined;
    return run(async () => {
      setError(null);
      try {
        const outcome = await submitExam(exam.id, exam.questions.map(item => ({ question_id: item.id, answer_index: answers[item.id] })));
        try { sessionStorage.removeItem(storageKey(exam.id)); } catch { /* Nada que limpiar. */ }
        setResult(outcome);
      } catch (cause) {
        const finished = cause.code === 'ALREADY_SUBMITTED' || cause.code === 'EXAM_NOT_AVAILABLE';
        // Un examen ya enviado (o reemplazado) no se puede retomar: sus respuestas guardadas ya no sirven.
        if (finished) { try { sessionStorage.removeItem(storageKey(exam.id)); } catch { /* Nada que limpiar. */ } }
        setError({ message: cause.message, finished });
      }
    }, 'submit');
  }

  if (result) {
    return (
      <div className="exam-player">
        <div className="exam-player__card exam-player__result">
          <CheckCircle2 size={40} className="exam-player__result-icon" aria-hidden="true" />
          <h2>Enviaste tu evaluación</h2>
          <p className="exam-player__score"><strong>{result.correct} de {result.total}</strong> respuestas correctas ({result.percentage} %)</p>
          <div className="exam-player__skills">
            {result.bySkill.map(skill => {
              const percentage = skill.total ? Math.round((skill.correct / skill.total) * 100) : 0;
              return (
                <div key={skill.skill_id} className="exam-player__skill">
                  <div className="exam-player__skill-head"><span>{skill.skill_name}</span><span>{skill.correct} de {skill.total}</span></div>
                  <div className={`exam-player__bar exam-player__bar--${barTone(percentage)}`}><i style={{ width: `${percentage}%` }} /></div>
                </div>
              );
            })}
          </div>
          <Button onClick={() => onFinished(result)}>Volver a Evaluaciones</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="exam-player">
      <div className="exam-player__top">
        <Button variant="ghost" iconLeft={<ArrowLeft size={16} />} onClick={onCancel} disabled={isSubmitting}>Salir y continuar después</Button>
        <span className="exam-player__count">{answeredCount} de {total} respondidas</span>
      </div>
      <div className="exam-player__progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={answeredCount}><i style={{ width: `${(answeredCount / total) * 100}%` }} /></div>

      {error && (
        <Alert variant="danger" icon={<Info size={18} />}>
          {error.message}
          {error.finished && <> <button type="button" className="exam-player__link" onClick={onCancel}>Volver a Evaluaciones</button></>}
        </Alert>
      )}

      {reviewing ? (
        <div className="exam-player__card">
          <h2>Revisa antes de enviar</h2>
          <p className="exam-player__hint">
            {answeredCount === total ? 'Respondiste todas las preguntas. Una vez enviada, la evaluación no se puede repetir.' : `Te faltan ${total - answeredCount} pregunta(s) por responder.`}
          </p>
          <div className="exam-player__grid">
            {exam.questions.map((item, position) => (
              <button
                key={item.id} type="button" disabled={isSubmitting}
                className={`exam-player__dot${Number.isInteger(answers[item.id]) ? ' exam-player__dot--done' : ''}`}
                onClick={() => { setIndex(position); setReviewing(false); }}
                aria-label={`Pregunta ${position + 1}${Number.isInteger(answers[item.id]) ? ', respondida' : ', sin responder'}`}
              >{position + 1}</button>
            ))}
          </div>
          <div className="exam-player__nav">
            <Button variant="ghost" onClick={() => setReviewing(false)} disabled={isSubmitting}>Volver a las preguntas</Button>
            <Button onClick={handleSubmit} loading={isSubmitting} disabled={answeredCount < total}>Enviar evaluación</Button>
          </div>
        </div>
      ) : (
        <div className="exam-player__card">
          <span className="exam-player__step">Pregunta {index + 1} de {total}</span>
          <h2 className="exam-player__question">{question.question}</h2>
          <div className="exam-player__options" role="radiogroup" aria-label="Opciones de respuesta">
            {question.options.map((option, optionIndex) => (
              <button
                key={optionIndex} type="button" role="radio" aria-checked={answers[question.id] === optionIndex}
                className={`exam-player__option${answers[question.id] === optionIndex ? ' exam-player__option--selected' : ''}`}
                onClick={() => choose(optionIndex)}
              >
                <span className="exam-player__letter">{String.fromCharCode(65 + optionIndex)}</span>
                <span>{option}</span>
              </button>
            ))}
          </div>
          <div className="exam-player__nav">
            <Button variant="ghost" iconLeft={<ArrowLeft size={16} />} onClick={() => setIndex(index - 1)} disabled={index === 0}>Anterior</Button>
            {index < total - 1
              ? <Button iconRight={<ArrowRight size={16} />} onClick={() => setIndex(index + 1)}>Siguiente</Button>
              : <Button onClick={() => setReviewing(true)}>Revisar y enviar</Button>}
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamPlayer;
