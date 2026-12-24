import React, { useEffect, useState } from 'react';
import { CircleX } from 'lucide-react';
import { Alert } from '@/components/feedback';
import { Button } from '@/components/ui';
import CourseReviewHistoryDialog from '../CourseReviewHistoryDialog/CourseReviewHistoryDialog';

const ORDINALS = ['primer', 'segundo', 'tercer', 'cuarto', 'quinto'];
const formatWhen = (value) => new Date(value).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

/** Por qué Clarity devolvió el curso, a la vista mientras se corrige. */
export default function RejectionNotice({ course, loadEvents }) {
  const [events, setEvents] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    // Sin historial el motivo se muestra igual: solo faltan el quién y el cuándo.
    loadEvents?.(course.id).then((list) => { if (active && Array.isArray(list)) setEvents(list); }, () => {});
    return () => { active = false; };
  }, [course.id, loadEvents]);

  const rejections = events.filter((event) => event.event === 'rejected').sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const last = rejections.at(-1);
  const detail = last && [
    last.actor_name,
    formatWhen(last.created_at),
    rejections.length > 1 && `es el ${ORDINALS[rejections.length - 1] ?? `${rejections.length}.º`} rechazo`,
  ].filter(Boolean).join(' · ');

  return (
    <>
      <Alert variant="danger" className="course-wizard-view__rejected" icon={<CircleX size={18} />} title={course.review_notes ? `Rechazado: ${course.review_notes}` : 'Rechazado: corrígelo y vuelve a enviarlo'}>
        {detail && <span>{detail}</span>}
        {loadEvents && <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>Ver historial</Button>}
      </Alert>
      {open && <CourseReviewHistoryDialog course={course} loadEvents={loadEvents} onClose={() => setOpen(false)} />}
    </>
  );
}
