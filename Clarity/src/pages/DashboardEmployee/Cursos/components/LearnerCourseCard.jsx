import React, { useState } from 'react';
import { CheckCircle2, Clock, Image as ImageIcon, LoaderCircle } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { formatHours } from './courseHours';

const SOON_DAYS = 7;
const shortDate = value => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' }).format(new Date(value)).replace(' de ', ' ').replace('.', '');

/** Estado del curso para quien aprende, con lo que trae `opportunity` y, si lo tiene, su fecha límite. */
function learnerStatus(opportunity = {}, dueAt, now) {
  if (opportunity.relationship === 'completed') return { label: 'Completado', variant: 'success', Icon: CheckCircle2 };
  const due = dueAt ? Date.parse(dueAt) : null;
  if (due !== null && due < now) return { label: 'Vencido', variant: 'danger', Icon: Clock, note: `Venció ${shortDate(dueAt)}` };
  const note = due === null ? null : `Vence ${shortDate(dueAt)}`;
  if (due !== null && due - now <= SOON_DAYS * 86400000) return { label: 'Por vencer', variant: 'warning', Icon: Clock, note };
  if (opportunity.enrollment_id) return { label: 'En curso', variant: 'info', Icon: LoaderCircle, note };
  if (opportunity.is_reinforcement) return { label: 'Refuerzo', variant: 'warning' };
  return { label: 'Nuevo', variant: 'neutral' };
}

/** Por qué le aparece el curso, en una frase. */
function learnerReason(opportunity = {}) {
  if (opportunity.enrollment_origin === 'company') return 'Asignado por tu empresa.';
  if (opportunity.is_reinforcement) return 'Por tu diagnóstico: refuerza una competencia de tu cargo.';
  if (opportunity.matches_personal_goal) return 'Relacionado con tu plan personal.';
  return null;
}

/**
 * Tarjeta de curso para quien aprende: estado, título, competencia y duración, avance y una sola acción.
 * `onOpen` abre el curso (o su vista previa si aún no está inscrito).
 */
export default function LearnerCourseCard({ course, onOpen, busy = false, showReason = false, dueAt }) {
  const [failedImage, setFailedImage] = useState(null);
  const [now] = useState(() => Date.now());
  const opportunity = course.opportunity || {};
  const status = learnerStatus(opportunity, dueAt, now);
  const enrolled = Boolean(opportunity.enrollment_id);
  const completed = opportunity.relationship === 'completed';
  const percent = Math.max(0, Math.min(100, Number(opportunity.progress_percent) || 0));
  const meta = [course.competencies?.[0], formatHours(course.duration_hours)].filter(Boolean).join(' · ');
  const reason = showReason ? learnerReason(opportunity) : null;
  const action = completed ? 'Repasar' : enrolled ? (percent > 0 ? 'Continuar' : 'Empezar') : 'Ver curso';

  return (
    <article className="learner-card">
      <div className="learner-card__thumb">
        {course.thumbnail_url && failedImage !== course.thumbnail_url
          ? <img src={course.thumbnail_url} alt="" loading="lazy" onError={() => setFailedImage(course.thumbnail_url)} />
          : <ImageIcon size={22} aria-hidden="true" />}
      </div>
      <div className="learner-card__body">
        <div className="learner-card__status">
          <Badge variant={status.variant} dot={false}>{status.Icon && <status.Icon size={12} aria-hidden="true" />}{status.label}</Badge>
          {status.note && <span className="learner-card__due">{status.note}</span>}
        </div>
        <h3 className="learner-card__title">{course.title}</h3>
        {meta && <p className="learner-card__meta">{meta}</p>}
        {reason && <p className="learner-card__reason">{reason}</p>}
        {enrolled && !completed && (
          <div className="learner-card__progress">
            <div className="learner-card__track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={`Avance de ${course.title}`}>
              <span style={{ width: `${percent}%` }} />
            </div>
            <span className="learner-card__percent">{percent} %</span>
          </div>
        )}
        <div className="learner-card__actions">
          <Button size="sm" variant={enrolled && !completed && percent > 0 ? 'primary' : 'outline'} onClick={() => { if (!busy) onOpen(course); }} aria-disabled={busy || undefined} aria-label={`${action}: ${course.title}`}>{action}</Button>
        </div>
      </div>
    </article>
  );
}
