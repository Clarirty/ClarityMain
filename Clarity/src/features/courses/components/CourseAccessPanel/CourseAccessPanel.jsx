import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { Alert, LoadingState, useToast } from '@/components/feedback';
import { CalendarClock, Info } from 'lucide-react';
import { useInFlight } from '@/hooks/useInFlight';
import CourseModeChoices from '../CourseModeChoices';
import CourseRecipientPicker from '../CourseRecipientPicker/CourseRecipientPicker';
import { getCourseAccess, saveCourseAccess } from '../../services/courseService';
import './CourseAccessPanel.css';

const daysText = days => `${days} ${days === 1 ? 'día' : 'días'}`;

/**
 * Acceso de la organización a un curso que no es suyo (de Clarity o de un proveedor). Su admin no lo edita ni lo
 * borra: decide si llega como sugerencia, obligatorio para todos o no listado para ciertos grupos y personas. El
 * plazo lo fijó quien creó el curso y aquí solo se informa.
 */
export default function CourseAccessPanel({ course, onSaved, onCancel }) {
  const toast = useToast();
  const { run, busy } = useInFlight();
  const [access, setAccess] = useState(null);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getCourseAccess(course.id, controller.signal)
      .then(data => setAccess({ ...data, recipient_user_ids: data.recipient_user_ids || [], recipient_group_ids: data.recipient_group_ids || [] }))
      .catch(cause => { if (cause.name !== 'AbortError') setError(cause.message || 'No pudimos cargar el acceso a este curso.'); });
    return () => controller.abort();
  }, [course.id]);

  if (error) return <Alert variant="danger">{error}</Alert>;
  if (!access) return <LoadingState label="Cargando el acceso…" />;

  const needsPeople = access.mode === 'unlisted' && !access.recipient_user_ids.length && !access.recipient_group_ids.length;

  const save = event => {
    event.preventDefault();
    if (needsPeople) return undefined;
    return run(async () => {
      setSaveError('');
      try {
        const saved = await saveCourseAccess(course.id, {
          mode: access.mode,
          recipient_user_ids: access.mode === 'unlisted' ? access.recipient_user_ids : [],
          recipient_group_ids: access.mode === 'unlisted' ? access.recipient_group_ids : [],
        });
        const assigned = Number(saved.assigned_now) || 0;
        toast.success(assigned ? `Acceso guardado. Se asignó como obligatorio a ${assigned} ${assigned === 1 ? 'persona' : 'personas'}.` : 'Acceso guardado.');
        onSaved?.(saved);
      } catch (cause) { setSaveError(cause.message || 'No pudimos guardar el acceso.'); }
    }, 'save');
  };

  return (
    <form className="course-access" onSubmit={save}>
      <p className="course-access__intro">
        <Info size={16} aria-hidden="true" />
        <span>«{course.title}» lo publica {course.provider_id ? course.provider_name || 'un proveedor' : 'Clarity'}. Puedes decidir cómo llega a tu gente, pero no editarlo ni eliminarlo.</span>
      </p>
      <CourseModeChoices legend="Cómo se asigna" value={access.mode} onChoose={mode => setAccess(current => ({ ...current, mode }))} />
      {access.mode === 'unlisted' && (
        <CourseRecipientPicker
          variant="list"
          userIds={access.recipient_user_ids}
          groupIds={access.recipient_group_ids}
          onChange={({ userIds, groupIds }) => setAccess(current => ({ ...current, recipient_user_ids: userIds, recipient_group_ids: groupIds }))}
        />
      )}
      <div className="course-access__due">
        <CalendarClock size={18} aria-hidden="true" />
        <div>
          <strong>{access.due_days ? `Plazo: ${daysText(access.due_days)}` : 'Sin plazo'}</strong>
          <small>{access.due_days ? 'Cuenta desde que se le asigna a cada persona. ' : 'Quien lo recibe no tiene fecha límite. '}Lo define quien creó el curso.</small>
        </div>
      </div>
      {access.mode !== 'suggested' && <p className="course-access__note">Cambiarlo después a sugerencia no le quita el curso a quien ya lo recibió.</p>}
      {saveError && <p className="course-access__error" role="alert">{saveError}</p>}
      <div className="course-access__actions">
        <Button variant="ghost" type="button" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" loading={busy} disabled={needsPeople}>Guardar acceso</Button>
      </div>
    </form>
  );
}
