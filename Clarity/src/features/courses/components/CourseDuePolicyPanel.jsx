import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui';
import { Input } from '@/components/form';
import { Modal, useToast } from '@/components/feedback';
import { useInFlight } from '@/hooks/useInFlight';
import SettingRow from '@/components/ui/SettingRow/SettingRow';
import { saveCourseDuePolicy } from '../services/courseService';

const toDays = value => (value.trim() === '' ? null : Number(value));
const isInvalid = days => days !== null && (!Number.isInteger(days) || days < 1 || days > 365);
const RANGE_ERROR = 'Ingresa un número entero entre 1 y 365.';

function DueDaysDialog({ current, onSaved, onClose }) {
  const toast = useToast();
  const [exam, setExam] = useState(current ? String(current) : '');
  const { run, busy: isSaving } = useInFlight();
  const [error, setError] = useState('');
  const examDays = toDays(exam);
  const invalid = isInvalid(examDays);
  const unchanged = examDays === (current ?? null);

  function save(event) {
    event.preventDefault();
    if (invalid || unchanged) return undefined;
    return run(async () => {
      setError('');
      try {
        await saveCourseDuePolicy({ exam_days: examDays });
        toast.success('Guardamos el plazo del examen diagnóstico.');
        await onSaved();
        onClose();
      } catch (cause) { setError(cause.message); }
    }, 'save');
  }

  return (
    <Modal isOpen onClose={onClose} title="Editar dato" size="sm">
      <form className="modal-form" onSubmit={save} noValidate>
        <Input label="Plazo del examen diagnóstico (días)" type="number" min="1" max="365" inputMode="numeric" placeholder="Sin plazo" value={exam} onChange={event => setExam(event.target.value)} error={invalid ? RANGE_ERROR : error || undefined} autoFocus fullWidth />
        <p className="modal-form__hint">Días para responderlo desde que queda disponible; aplica también a los pendientes. Vacío: no vence.</p>
        <div className="modal-actions">
          <Button type="button" variant="ghost" onClick={onClose} disabled={isSaving}>Cancelar</Button>
          <Button type="submit" loading={isSaving} disabled={invalid || unchanged}>Guardar</Button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Plazo del examen diagnóstico que define el administrador de la empresa: días para responderlo, desde que queda
 * disponible. El plazo de los cursos no se define aquí: lo trae cada curso (se fija al crearlo o editarlo).
 */
export default function CourseDuePolicyPanel({ policy, onChanged }) {
  const [editing, setEditing] = useState(false);
  const days = policy?.exam_days;
  return <>
    <SettingRow
      label="Plazo del examen diagnóstico"
      value={days ? `${days} ${days === 1 ? 'día' : 'días'}` : 'Sin plazo: no vence'}
      action={<button type="button" className="setting-row__edit" onClick={() => setEditing(true)} aria-label="Editar el plazo del examen diagnóstico"><Pencil size={14} /></button>}
    />
    {editing && <DueDaysDialog current={days} onSaved={onChanged} onClose={() => setEditing(false)} />}
  </>;
}
