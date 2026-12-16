import React, { useState } from 'react';
import { Button, Card } from '@/components/ui';
import { ArrowLeft, ChevronDown } from 'lucide-react';
import { formatExamDate } from './examFormat';
import { ExamQuestionPreview } from './ExamQuestionPreview';
import './VersionResultsPanel.css';

export const VersionResultsPanel = ({ detail, onClose }) => {
  const [filter, setFilter] = useState('all');
  const { exam, result, questions, person } = detail;
  const failedCount = questions.filter(question => question.is_correct === false).length;
  const visible = filter === 'failed' ? questions.filter(question => question.is_correct === false) : questions;

  return <Card className="ver-review fade-in">
    <header className="ver-review__header">
      <div>
        <p className="ver-review__eyebrow">Revisión de examen</p>
        <h3>Versión {exam.version}</h3>
        <p className="ver-review__meta">{result
          ? `Respondido el ${formatExamDate(exam.completedAt)} por ${person.full_name}`
          : 'Esta versión aún no tiene respuestas.'}</p>
      </div>
      <Button variant="ghost" size="sm" iconLeft={<ArrowLeft size={15} />} onClick={onClose}>Volver a la ficha</Button>
    </header>

    {result ? <div className="ver-review__score" aria-label={`Resultado: ${result.percentage} por ciento`}>
      <strong>{result.percentage}%</strong>
      <span>{result.correct} de {result.total} respuestas correctas</span>
    </div> : <p className="ver-review__pending">Se muestran las preguntas y sus respuestas correctas.</p>}

    {result?.bySkill?.length > 0 && <details className="ver-review__breakdown">
      <summary><span>Resultados por competencia</span><small>{result.bySkill.length}</small><ChevronDown size={16} aria-hidden="true" /></summary>
      <ul className="ver-review__skills">
        {result.bySkill.map(skill => <li key={skill.skill_id}>
          <strong>{skill.skill_name}</strong>
          <span>{skill.correct} de {skill.total} correctas</span>
          <b>{skill.total ? Math.round(skill.correct / skill.total * 100) : 0}%</b>
        </li>)}
      </ul>
    </details>}

    {result && <div className="ver-review__filters" role="tablist" aria-label="Filtrar preguntas">
      <button type="button" role="tab" aria-selected={filter === 'all'} className={filter === 'all' ? 'is-active' : ''} onClick={() => setFilter('all')}>Todas ({questions.length})</button>
      <button type="button" role="tab" aria-selected={filter === 'failed'} className={filter === 'failed' ? 'is-active' : ''} onClick={() => setFilter('failed')}>Solo falladas ({failedCount})</button>
    </div>}

    {visible.length
      ? <ExamQuestionPreview key={filter} questions={visible} graded={Boolean(result)} />
      : <p className="ver-review__empty">No hubo preguntas falladas en esta versión.</p>}
  </Card>;
};
