import React, { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui';
import { Textarea } from '@/components/form';
import { Modal, useToast } from '@/components/feedback';
import { useInFlight } from '@/hooks/useInFlight';
import SettingRow from '@/components/ui/SettingRow/SettingRow';
import { requestCourseQuota } from '../services/courseService';

const DEFAULT_MESSAGE = 'Necesitamos ampliar el cupo de cursos propios de nuestra empresa.';

export function QuotaRequestDialog({ onSent, onClose }) {
  const toast = useToast();
  const { run, busy: isSaving } = useInFlight();
  const [requestKey] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [error, setError] = useState('');

  function send(event) {
    event.preventDefault();
    return run(async () => {
      setError('');
      try {
        await requestCourseQuota(message, requestKey);
        toast.success('Tu ticket quedó registrado en Soporte.');
        onSent();
      } catch (cause) { setError(cause.message); }
    }, 'request');
  }

  return (
    <Modal isOpen onClose={onClose} title="Pedir más cupo" size="sm">
      <form className="modal-form" onSubmit={send}>
        <Textarea label="Cuéntanos qué necesita tu empresa" rows={4} minLength={10} maxLength={1500} required value={message} onChange={event => setMessage(event.target.value)} disabled={isSaving} error={error || undefined} fullWidth />
        <p className="modal-form__hint">Incluiremos la empresa y el cupo actual. Puedes seguir la respuesta en Soporte.</p>
        <div className="modal-actions">
          <Button type="button" variant="ghost" onClick={onClose} disabled={isSaving}>Cancelar</Button>
          <Button type="submit" loading={isSaving} disabled={message.trim().length < 10}>Enviar ticket</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Cupo de cursos propios del convenio, compartido entre los administradores; los de Clarity no lo consumen. */
export default function CourseQuotaPanel({ context }) {
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState(false);
  const quota = context.quota;
  return <>
    <SettingRow
      label="Cursos propios del convenio"
      value={quota ? `${quota.used} de ${quota.limit} usados` : null}
      note={sent ? 'Ticket enviado: sigue la respuesta en Soporte.' : context.can_create ? 'Los cursos de Clarity no lo consumen.' : 'Cupo lleno.'}
      action={!sent && <Button variant="secondary" size="sm" iconLeft={<MessageSquare size={14} />} onClick={() => setAsking(true)}>Pedir más</Button>}
    />
    {asking && <QuotaRequestDialog onSent={() => { setSent(true); setAsking(false); }} onClose={() => setAsking(false)} />}
  </>;
}
