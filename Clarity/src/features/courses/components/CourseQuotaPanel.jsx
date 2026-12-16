import React, { useState } from 'react';
import { Card, Button } from '@/components/ui';
import { Select } from '@/components/form';
import { Alert } from '@/components/feedback';
import { Building2, ChevronDown, Info, MessageSquare, CheckCircle2 } from 'lucide-react';
import { useInFlight } from '@/hooks/useInFlight';
import { setCompanyCourseLimit, requestCourseQuota } from '../services/courseService';
import './CourseQuotaPanel.css';

export default function CourseQuotaPanel({ context, onChanged }) {
  const [expanded, setExpanded] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  // Un solo envío a la vez aunque se dispare dos veces seguidas (doble clic o Enter repetido).
  const { run, busy: isSaving } = useInFlight();
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [requestKey] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState('Necesitamos ampliar el cupo de cursos propios de nuestra empresa.');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isDeveloper = context.role === 'Developer';
  const companies = context.companies || [];
  const selected = companies.find(company => company.id === selectedId);
  const quota = context.quota;

  function saveLimit(event) {
    event.preventDefault();
    if (!selected) return undefined;
    const limit = Number(new FormData(event.currentTarget).get('limit'));
    return run(async () => {
      setError(''); setNotice('');
      try {
        await setCompanyCourseLimit(selected.id, limit);
        setNotice('Cupo actualizado. Los cursos existentes conservan su contenido.');
        await onChanged();
      } catch (cause) { setError(cause.message); }
    }, 'limit');
  }

  function sendRequest(event) {
    event.preventDefault();
    return run(async () => {
      setError('');
      try {
        await requestCourseQuota(message, requestKey);
        setRequestSent(true); setRequestOpen(false);
      } catch (cause) { setError(cause.message); }
    }, 'request');
  }

  const header = <>
    <Building2 size={20} aria-hidden="true" />
    <div><h2>{isDeveloper ? 'Gestionar capacidad de creación por empresa' : 'Cursos propios de tu empresa'}</h2>
      <p>{isDeveloper ? 'Define cuántos cursos puede crear cada organización.' : 'El cupo se comparte entre los administradores. Los cursos de Clarity no lo consumen.'}</p>
    </div>
    {!isDeveloper && quota && <div className="course-quota__side">
      <span className="course-quota__usage">
        <strong className="course-quota__count" title="Cursos propios usados / cupo">{quota.used} / {quota.limit}</strong>
        {!context.can_create && <small>Cupo lleno</small>}
      </span>
      {!requestSent && <Button variant="outline" size="sm" iconLeft={<MessageSquare size={16} />} onClick={() => setRequestOpen(value => !value)} disabled={isSaving} aria-expanded={requestOpen}>{requestOpen ? 'Cancelar' : 'Poner un ticket'}</Button>}
    </div>}
    {isDeveloper && <ChevronDown size={18} className="course-quota__chevron" aria-hidden="true" />}
  </>;

  return (
    <Card className={`course-quota${isDeveloper && !expanded ? ' course-quota--collapsed' : ''}`}>
      {isDeveloper
        ? <button type="button" className="course-quota__header course-quota__toggle" aria-expanded={expanded} aria-controls="course-quota-body" onClick={() => setExpanded(value => !value)}>{header}</button>
        : <div className="course-quota__header">{header}</div>}
      {isDeveloper && <div id="course-quota-body" className={`course-quota__collapsible${expanded ? ' is-expanded' : ''}`} aria-hidden={!expanded}>
        <div className="course-quota__collapsible-inner">
          <div className="course-quota__body">
            {!companies.length ? <p className="form-hint">Aún no hay empresas vinculadas. Cuando se registren, podrás definir su cupo aquí.</p> : <div className={`course-quota__controls${selected ? ' course-quota__controls--selected' : ''}`}>
              <Select label="Organización" value={selectedId} onChange={value => { setSelectedId(value); setError(''); setNotice(''); }} placeholder="Selecciona una organización" options={companies.map(company => ({ value: company.id, label: company.name }))} disabled={isSaving || !expanded} />
              {selected && <form key={`${selected.id}:${selected.course_creation_limit}`} onSubmit={saveLimit}>
                <label>Cupo máximo<input className="course-field-control" type="number" name="limit" min="0" max="100000" step="1" required defaultValue={selected.course_creation_limit} disabled={isSaving || !expanded} /></label>
                <Button type="submit" loading={isSaving} disabled={!expanded}>Guardar cupo</Button>
                <p className="form-hint">{selected.used} curso(s) propio(s). Cero bloquea nuevas creaciones; no elimina cursos existentes.</p>
              </form>}
            </div>}
            {notice && <Alert variant="success" icon={<CheckCircle2 size={18} />}>{notice}</Alert>}
          </div>
        </div>
      </div>}
      {!isDeveloper && <>
        {requestSent && <Alert variant="success" icon={<CheckCircle2 size={18} />}>Tu ticket quedó registrado en Soporte. Allí puedes seguir la conversación con el equipo de Clarity.</Alert>}
        {requestOpen && <form className="course-quota__request" onSubmit={sendRequest}>
          <label htmlFor="course-quota-request">Cuéntanos qué necesita tu empresa</label>
          <textarea id="course-quota-request" className="course-field-control" rows={3} minLength={10} maxLength={1500} required value={message} onChange={event => setMessage(event.target.value)} disabled={isSaving} />
          <p className="form-hint">Incluiremos la empresa y el cupo actual. Revisa el mensaje antes de enviarlo.</p>
          <Button type="submit" loading={isSaving} disabled={message.trim().length < 10}>Enviar ticket</Button>
        </form>}
      </>}
      {error && <Alert variant="danger" icon={<Info size={18} />}>{error}</Alert>}
    </Card>
  );
}
