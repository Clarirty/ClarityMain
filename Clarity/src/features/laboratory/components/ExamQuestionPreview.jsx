import React, { useId, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Check } from 'lucide-react';
import { Button } from '@/components/ui';
import './ExamQuestionPreview.css';

export const ExamQuestionPreview = ({ questions, graded }) => {
  const [index, setIndex] = useState(0);
  const [showQuestionList, setShowQuestionList] = useState(false);
  const questionListId = useId();
  if (!questions.length) return null;
  const position = Math.min(index, questions.length - 1);
  const question = questions[position];

  return <section className="exam-review-question" aria-label={`Pregunta ${position + 1} de ${questions.length}`}>
    <div className="exam-review-question__toolbar">
      <div className="exam-review-question__meta">
        <strong>Pregunta {position + 1} de {questions.length}</strong>
        {question.skill_name && <span>{question.skill_name}</span>}
        {graded && <span>{question.is_correct ? 'Acertada' : 'Por revisar'}</span>}
      </div>
      {questions.length > 1 && <button type="button" className="exam-review-question__list-toggle" aria-expanded={showQuestionList} aria-controls={questionListId} onClick={() => setShowQuestionList(open => !open)}>
        Lista de preguntas <ChevronDown size={16} aria-hidden="true" />
      </button>}
    </div>
    {showQuestionList && <nav id={questionListId} className="exam-review-question__question-list" aria-label="Lista de preguntas">
      {questions.map((item, questionIndex) => <button type="button" key={item.id || questionIndex}
        className={questionIndex === position ? 'is-current' : ''}
        aria-current={questionIndex === position ? 'step' : undefined}
        aria-label={`Ir a la pregunta ${questionIndex + 1}${graded ? (item.is_correct ? ', acertada' : ', fallada') : ''}`}
        onClick={() => { setIndex(questionIndex); setShowQuestionList(false); }}>
        <span>{String(questionIndex + 1).padStart(2, '0')}</span>
        <small>{graded ? (item.is_correct ? 'Acertada' : 'Fallada') : 'Sin responder'}</small>
      </button>)}
    </nav>}
    <div className="exam-review-question__content">
      <h4>{question.question}</h4>
      <ol className="exam-review-question__options">
      {question.options.map((option, optionIndex) => {
        const isCorrect = optionIndex === question.correct_index;
        const isChosen = graded && optionIndex === question.answer_index;
        const label = isCorrect ? (isChosen ? 'Elegida · correcta' : 'Respuesta correcta') : isChosen ? 'Respuesta elegida' : '';
        return <li key={optionIndex} className={isCorrect ? 'is-correct' : isChosen ? 'is-chosen' : ''}>
          <span className="exam-review-question__letter">{String.fromCharCode(65 + optionIndex)}</span>
          <span className="exam-review-question__option-text">{option}</span>
          {label && <small>{isCorrect && <Check size={13} aria-hidden="true" />}{label}</small>}
        </li>;
      })}
      </ol>
      {question.rationale && <details className="exam-review-question__explanation"><summary>Ver explicación</summary><p>{question.rationale}</p></details>}
    </div>
    <footer className="exam-review-question__nav">
      <Button variant="ghost" size="sm" iconLeft={<ArrowLeft size={15} />} onClick={() => setIndex(position - 1)} disabled={position === 0}>Anterior</Button>
      <span>{position + 1} / {questions.length}</span>
      <Button variant="outline" size="sm" iconRight={<ArrowRight size={15} />} onClick={() => setIndex(position + 1)} disabled={position === questions.length - 1}>Siguiente</Button>
    </footer>
  </section>;
};
