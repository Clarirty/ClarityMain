import React from 'react';
import { Input, Textarea } from '@/components/form';
import TagInput from '@/components/ui/TagInput/TagInput';
import CoursePublicationFields from '../../../CoursePublicationFields';
import CourseDueDaysField from '../../../CourseDueDaysField';
import { estimateCourseHours, formatCourseHours } from '../../../../utils/estimateCourseDuration';
import './StepBasicInfo.css';

// `hidePublication` (panel de proveedor): el proveedor no decide visibilidad ni audiencia; Clarity publica al aprobar.
// Sí define el plazo para completarlo, que aplica cuando una empresa o el examen diagnóstico se lo asigna a alguien.
export default function StepBasicInfo({ data, onChange, context, taxonomy = [], hidePublication = false }) {
  return (
    <div className="step-basic-info fade-in">
      <div className="form-grid">
        <div className="form-group span-full">
          <Input id="course-title" label="Título del curso" placeholder="Ej. Comunicación escrita en el trabajo" value={data.title} onChange={event => onChange('title', event.target.value)} required maxLength={100} helperText={`${data.title.length}/100 caracteres`} />
        </div>
        <div className="form-group span-full">
          <Textarea id="course-description" label="Descripción corta *" placeholder="Qué aprenderá la persona y cómo podrá aplicarlo." value={data.description} onChange={event => onChange('description', event.target.value)} rows={3} maxLength={300} required fullWidth helperText={`${data.description.length}/300 caracteres`} />
        </div>
        <div className="form-group span-full">
          <p className="form-label">Duración estimada</p>
          <p className="step-basic-info__duration">{formatCourseHours(estimateCourseHours(data.content_blocks))}</p>
          <span className="form-hint">Se calcula sola con el contenido: lectura de los textos, videos y preguntas de las pruebas.</span>
        </div>
        <div className="form-group span-full">
          <TagInput label="Competencias que desarrolla *" value={data.competencies || []} onChange={tags => onChange('competencies', tags)} suggestions={[...new Set(taxonomy.map(item => item.skill))]} allowCustom={false} maxTags={3} hint="Selecciona entre 1 y 3 competencias del catálogo." />
          {!taxonomy.length && <p className="form-hint">Clarity debe configurar las competencias antes de crear cursos.</p>}
        </div>
      </div>
      {hidePublication
        ? <section className="course-publication" aria-label="Plazo del curso"><CourseDueDaysField value={data.due_days} onChange={days => onChange('due_days', days)} helperText="Obligatorio para enviarlo a revisión. Cuenta desde que se le asigna a cada persona." /></section>
        : <CoursePublicationFields data={data} onChange={onChange} context={context} />}
    </div>
  );
}
