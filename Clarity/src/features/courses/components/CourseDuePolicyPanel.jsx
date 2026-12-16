import React, { useState } from 'react';
import { Card, Button } from '@/components/ui';
import { Input } from '@/components/form';
import { Alert, useToast } from '@/components/feedback';
import { CalendarClock, Info } from 'lucide-react';
import { useInFlight } from '@/hooks/useInFlight';
import { saveCourseDuePolicy } from '../services/courseService';
import './CourseDuePolicyPanel.css';

const toDays = value => (value.trim() === '' ? null : Number(value));
const isInvalid = days => days !== null && (!Number.isInteger(days) || days < 1 || days > 365);
const RANGE_ERROR = 'Ingresa un número entero entre 1 y 365.';

/**
 * Plazo del examen diagnóstico que define el administrador de la empresa: días para responderlo, desde que queda
 * disponible; al cambiarlo aplica también a los exámenes que ya estaban pendientes. Vacío: no vence.
 * El plazo de los cursos ya no se define aquí: lo trae cada curso (se fija al crearlo o editarlo).
 */
export default function CourseDuePolicyPanel({ policy, onChanged }) {
  const toast = useToast();
  const [exam, setExam] = useState(policy?.exam_days ? String(policy.exam_days) : '');
  const { run, busy: isSaving } = useInFlight();
  const [error, setError] = useState('');
  const examDays = toDays(exam);
  const invalid = isInvalid(examDays);
  const unchanged = examDays === (policy?.exam_days ?? null);

  function save(event) {
    event.preventDefault();
    if (invalid || unchanged) return undefined;
    return run(async () => {
      setError('');
      try {
        await saveCourseDuePolicy({ exam_days: examDays });
        toast.success('Guardamos el plazo del examen diagnóstico.');
        await onChanged();
      } catch (cause) { setError(cause.message); }
    }, 'save');
  }

  return (
    <Card className="course-due-policy">
      <form onSubmit={save}>
        <div className="course-due-policy__row">
          <CalendarClock size={20} aria-hidden="true" />
          <div className="course-due-policy__text">
            <h2><label htmlFor="exam-due-days">Plazo del examen diagnóstico</label></h2>
            <p>Días para responderlo desde que queda disponible. Vacío: no vence.</p>
          </div>
          <div className="course-due-policy__controls">
            <div className="course-due-policy__days">
              <Input id="exam-due-days" type="number" min="1" max="365" inputMode="numeric" placeholder="Sin plazo" value={exam} onChange={event => setExam(event.target.value)} aria-invalid={invalid || undefined} aria-describedby={invalid ? 'exam-due-days-error' : undefined} />
              <span aria-hidden="true">días</span>
            </div>
            <Button type="submit" loading={isSaving} disabled={invalid || unchanged}>Guardar</Button>
          </div>
        </div>
        {invalid && <p id="exam-due-days-error" className="course-due-policy__error" role="alert">{RANGE_ERROR}</p>}
        {error && <Alert variant="danger" icon={<Info size={18} />}>{error}</Alert>}
      </form>
    </Card>
  );
}
