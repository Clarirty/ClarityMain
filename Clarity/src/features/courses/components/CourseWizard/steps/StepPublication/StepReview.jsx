import React from 'react';
import { Send } from 'lucide-react';
import { Alert } from '@/components/feedback';
import { estimateCourseHours, formatCourseHours } from '../../../../utils/estimateCourseDuration';
import PublishSummary from './PublishSummary';
import { reviewChecks } from './reviewChecks';
import './StepPublication.css';

/** Paso 3 del proveedor: no decide audiencia; aquí ve si el curso está listo para que Clarity lo revise. */
export default function StepReview({ data }) {
  return (
    <div className="step-publication fade-in">
      <Alert variant="info" icon={<Send size={18} />} title="Clarity revisa tu curso antes de publicarlo">
        Mientras está en revisión no puedes editarlo. Si algo falta, verás el motivo y podrás corregir.
      </Alert>
      <PublishSummary
        title="Listo para publicar"
        checks={reviewChecks(data)}
        facts={[['Piezas', data.content_blocks.length], ['Duración', formatCourseHours(estimateCourseHours(data.content_blocks))], ['Alcance', 'Revisión de Clarity']]}
      />
    </div>
  );
}
