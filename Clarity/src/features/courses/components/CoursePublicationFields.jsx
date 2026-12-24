import React, { useId } from 'react';
import { Alert } from '@/components/feedback';
import { Globe2, Building2, LockKeyhole, Archive } from 'lucide-react';
import CompanyAudiencePicker from './CompanyAudiencePicker';
import CourseRecipientPicker from './CourseRecipientPicker/CourseRecipientPicker';
import CourseModeChoices, { ChoiceGroup } from './CourseModeChoices';
import CourseDueDaysField from './CourseDueDaysField';
import { assignmentModeLabel } from './coursePublication';
import './CoursePublicationFields.css';

/**
 * Visibilidad, forma de compartir y plazo de un curso.
 *  - Developer (Clarity): publica para organizaciones elegidas o global, siempre como sugerencia. Cada admin decide
 *    después cómo llega a su gente (desde "Acceso"). Solo el examen diagnóstico lo asigna como obligatorio.
 *  - Admin para su organización: sugerencia (por defecto), obligatorio para todos o no listado (grupos y personas).
 *  - Developer editando el curso de una empresa: se respeta cómo lo compartió su admin.
 * El plazo lo define quien crea el curso, es obligatorio para publicarlo y cuenta desde que se le asigna a cada
 * persona (por su admin o por el diagnóstico). Quien toma una sugerencia por su cuenta no tiene vencimiento.
 */
export default function CoursePublicationFields({ data, onChange, context }) {
  const groupId = useId();
  const isDeveloper = context?.role === 'Developer';
  const companyCourse = Boolean(data.owner_company_id);
  const adminShares = !isDeveloper;
  const choice = data.status === 'draft' ? 'draft' : data.visibility;
  const companies = context?.companies || [];
  const published = data.status !== 'draft';
  const mode = data.unlisted ? 'unlisted' : data.mandatory ? 'mandatory' : 'suggested';

  const choose = value => {
    onChange('status', value === 'draft' ? 'draft' : 'published');
    if (value !== 'draft') onChange('visibility', value);
    if (value === 'public' && !isDeveloper && companies[0]) onChange('audience_company_ids', [companies[0].id]);
    // Clarity publica siempre como sugerencia: el modo es de cada empresa.
    if (value === 'global' || (isDeveloper && !companyCourse)) { onChange('mandatory', false); onChange('unlisted', false); }
  };

  const chooseMode = value => {
    onChange('mandatory', value === 'mandatory');
    onChange('unlisted', value === 'unlisted');
  };

  const choices = [
    { value: 'draft', label: 'Borrador', description: 'Solo tú puedes verlo.', icon: <LockKeyhole size={20} aria-hidden="true" /> },
    isDeveloper && !companyCourse
      ? { value: 'public', label: 'Organizaciones elegidas', description: 'Sugerencia solo para las organizaciones que selecciones. Su admin decide si lo vuelve obligatorio.', icon: <Building2 size={20} aria-hidden="true" /> }
      : { value: 'public', label: 'Publicado', description: isDeveloper ? 'Para la empresa que creó el curso.' : 'Para tu organización.', icon: <Building2 size={20} aria-hidden="true" /> },
    ...(isDeveloper && !companyCourse ? [{ value: 'global', label: 'Global', description: 'Sugerencia para todas las organizaciones. Cada admin decide cómo llega a su gente.', icon: <Globe2 size={20} aria-hidden="true" /> }] : []),
  ];

  return (
    <section className="course-publication" aria-label="Publicación del curso">
      {data.status === 'archived' && <Alert variant="info" icon={<Archive size={18} />}>Este curso está archivado. Elige una visibilidad para volver a publicarlo o guardarlo como borrador.</Alert>}
      <ChoiceGroup legend="Visibilidad del curso" name={groupId} value={choice} choices={choices} onChoose={choose} />
      {published && data.visibility === 'public' && isDeveloper && (
        <fieldset className="course-publication__fieldset">
          <legend>Organizaciones destinatarias</legend>
          <CompanyAudiencePicker selected={data.audience_company_ids || []} onChange={ids => onChange('audience_company_ids', ids)} companies={companies} isDeveloper={isDeveloper} />
        </fieldset>
      )}
      {published && data.visibility === 'public' && isDeveloper && companyCourse && (
        <p className="form-hint">Su admin lo comparte como <strong>{(assignmentModeLabel({ ...data, status: 'published' }) || 'Sugerencia').toLocaleLowerCase('es')}</strong>. Eso lo decide la empresa.</p>
      )}
      {published && data.visibility === 'public' && adminShares && (
        <>
          <CourseModeChoices value={mode} onChoose={chooseMode} legend="Modo de asignación" />
          {mode === 'unlisted' && (
            <CourseRecipientPicker
              variant="list"
              title="Audiencia"
              userIds={data.recipient_user_ids || []}
              groupIds={data.recipient_group_ids || []}
              onChange={({ userIds, groupIds }) => { onChange('recipient_user_ids', userIds); onChange('recipient_group_ids', groupIds); }}
            />
          )}
        </>
      )}
      <CourseDueDaysField value={data.due_days} onChange={days => onChange('due_days', days)} required={published} />
    </section>
  );
}
