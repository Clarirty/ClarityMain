import React from 'react';
import { Input } from '@/components/form';
import { dueDaysError, toDueDays } from './coursePublication';
import './CoursePublicationFields.css';

/**
 * Plazo para completar el curso, en días. Lo define quien crea el curso (Clarity, un proveedor o la empresa dueña)
 * y aplica cada vez que el curso se le asigna a alguien: por su admin o por el examen diagnóstico. Es obligatorio
 * para publicarlo (`required`) o enviarlo a revisión; un borrador puede guardarse sin él.
 */
export default function CourseDueDaysField({ value, onChange, required = false, helperText = 'Obligatorio para publicarlo. Cuenta desde que se le asigna a cada persona.' }) {
  const error = dueDaysError(value, { required });
  return (
    <div className="course-publication__due">
      <Input
        id="course-due-days"
        label="Plazo para completarlo (días) *"
        type="number" min="1" max="365" step="1" inputMode="numeric" placeholder="Ej.: 30"
        value={value ?? ''}
        onChange={event => onChange(toDueDays(event.target.value))}
        error={error || undefined}
        helperText={helperText}
      />
    </div>
  );
}
