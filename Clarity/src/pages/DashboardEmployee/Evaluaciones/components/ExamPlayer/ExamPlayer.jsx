import React, { useEffect, useMemo, useState } from "react";
import { CircleCheck, Info } from "lucide-react";
import { Button } from "@/components/ui";
import { Alert, Modal } from "@/components/feedback";
import ChallengeShell from "@/features/challenges/components/ChallengeShell/ChallengeShell";
import { useInFlight } from "@/hooks/useInFlight";
import { submitExam } from "../../services/evaluacionesService";
import { loadSavedAnswers, saveAnswers, clearAnswers } from "../../services/examAnswers";
import "./ExamPlayer.css";

const barTone = percentage => (percentage >= 80 ? 'high' : percentage >= 50 ? 'mid' : 'low');

/**
 * ExamPlayer: a pantalla completa, una pregunta por pantalla, con resumen y confirmación antes de
 * enviar. Las respuestas se guardan en la pestaña por si se cierra sin querer.
 *
 * @param {Object}   exam       - { id, version, jobTitle, questions: [{ id, question, options }] }
 * @param {Function} onFinished - Se llama al terminar de ver el resultado.
 * @param {Function} onCancel   - Salir sin enviar; el progreso queda guardado.
 */
const ExamPlayer = ({ exam, onFinished, onCancel }) => {
  const [answers, setAnswers] = useState(() => loadSavedAnswers(exam.id));
  // Al retomar se vuelve a la primera sin responder.
  const [index, setIndex] = useState(() => Math.max(0, exam.questions.findIndex(item => !Number.isInteger(loadSavedAnswers(exam.id)[item.id]))));
  const [leaving, setLeaving] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  // El envío es de una sola vez: un segundo clic mientras el primero está en curso se ignora.
  const { run, busy: isSubmitting } = useInFlight();
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const total = exam.questions.length;
  const answeredCount = useMemo(() => exam.questions.filter(question => Number.isInteger(answers[question.id])).length, [answers, exam.questions]);
  const question = exam.questions[index];

  useEffect(() => { saveAnswers(exam.id, answers); }, [answers, exam.id]);

  const choose = optionIndex => setAnswers(previous => ({ ...previous, [question.id]: optionIndex }));

  function handleSubmit() {
    if (answeredCount < total) return undefined;
    return run(async () => {
      setError(null);
      try {
        const outcome = await submitExam(exam.id, exam.questions.map(item => ({ question_id: item.id, answer_index: answers[item.id] })));
        clearAnswers(exam.id);
        setResult(outcome);
      } catch (cause) {
        const finished = cause.code === 'ALREADY_SUBMITTED' || cause.code === 'EXAM_NOT_AVAILABLE';
        // Un examen ya enviado (o reemplazado) no se puede retomar: sus respuestas guardadas ya no sirven.
        if (finished) clearAnswers(exam.id);
        setError({ message: cause.message, finished });
      }
    }, 'submit');
  }

  const shell = (segmentsDone, onExit, children) => (
    <ChallengeShell
      label="Evaluación diagnóstica" trackLabel="Avance de la evaluación" exitLabel="Salir de la evaluación" phase="Diagnóstico"
      segments={{ total, done: segmentsDone }} stepLabel={`${segmentsDone} de ${total} respondidas`} onExit={onExit}
    >
      {children}
    </ChallengeShell>
  );

  if (result) {
    return shell(total, () => onFinished(result), (
      <div className="exam-player exam-player__result">
        <CircleCheck size={32} strokeWidth={1.75} className="exam-player__result-icon" aria-hidden="true" />
        <h1>Listo, gracias</h1>
        <p className="exam-player__hint">Ya guardamos tus respuestas. Tu resultado también queda en Rendimiento.</p>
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
        <Button size="lg" onClick={() => onFinished(result)}>Volver a evaluaciones</Button>
      </div>
    ));
  }

  return shell(answeredCount, () => { if (!isSubmitting) setLeaving(true); }, (
    <div className="exam-player">
      {error && (
        <Alert variant="danger" icon={<Info size={18} />}>
          {error.message}
          {error.finished && <> <button type="button" className="exam-player__link" onClick={onCancel}>Volver a Evaluaciones</button></>}
        </Alert>
      )}

      {reviewing ? (
        <>
          <h1 className="exam-player__question">Revisa antes de enviar</h1>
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
            <Button variant="secondary" onClick={() => setReviewing(false)} disabled={isSubmitting}>Volver a las preguntas</Button>
            <Button onClick={handleSubmit} loading={isSubmitting} disabled={answeredCount < total}>Enviar evaluación</Button>
          </div>
        </>
      ) : (
        <>
          <span className="exam-player__step">Situación {index + 1} de {total}</span>
          <h1 className="exam-player__question">{question.question}</h1>
          <p className="exam-player__hint">¿Qué harías?</p>
          <div className="exam-player__options" role="radiogroup" aria-label="Opciones de respuesta">
            {question.options.map((option, optionIndex) => (
              <button
                key={`${question.id}-${optionIndex}`} type="button" role="radio" aria-checked={answers[question.id] === optionIndex}
                className={`exam-player__option${answers[question.id] === optionIndex ? ' exam-player__option--selected' : ''}`}
                onClick={() => choose(optionIndex)}
              >
                <span className="exam-player__radio" aria-hidden="true" />
                <span>{option}</span>
              </button>
            ))}
          </div>
          <div className="exam-player__nav">
            <Button variant="secondary" onClick={() => setIndex(index - 1)} disabled={index === 0}>Anterior</Button>
            {index < total - 1
              ? <Button onClick={() => setIndex(index + 1)}>Siguiente</Button>
              : <Button onClick={() => setReviewing(true)}>Revisar y enviar</Button>}
          </div>
          <p className="exam-player__note">Puedes salir y retomar. Tus respuestas se guardan en esta pestaña.</p>
        </>
      )}

      <Modal
        isOpen={leaving} onClose={() => setLeaving(false)} title="¿Salir por ahora?" size="sm"
        footer={<>
          <Button variant="secondary" onClick={() => setLeaving(false)}>Seguir aquí</Button>
          <Button onClick={onCancel}>Salir</Button>
        </>}
      >
        <p className="exam-player__hint">Tu avance queda guardado en esta pestaña y puedes retomar donde ibas.</p>
      </Modal>
    </div>
  ));
};

export default ExamPlayer;
