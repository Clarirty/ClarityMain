import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { Check, Send } from 'lucide-react';

export const MAX_SKILLS = 12;
const MIN_GOAL = 10;
const LIMITS = { goal_summary: 1000, project_context: 1500, desired_outcome: 1000 };

/**
 * PlanComposer — la caja de abajo del chat del plan de estudio, para responder la pregunta en curso: un texto (Enter
 * envía; Mayús + Enter hace un salto de línea) o, en la de áreas, una lista para marcar. Las opcionales se pueden omitir.
 *
 * @param {object}   step     - La pregunta: { field, question, optional }.
 * @param {*}        value    - La respuesta que ya tenía (texto o ids de áreas).
 * @param {Array}    taxonomy - Las áreas posibles: [{ id, skill }].
 * @param {boolean}  disabled - Mientras el mensaje se "escribe".
 * @param {Function} onAnswer - Recibe la respuesta.
 */
export default function PlanComposer({ step, value, taxonomy, disabled, onAnswer }) {
  const [text, setText] = useState(Array.isArray(value) ? '' : value);
  const [picked, setPicked] = useState(Array.isArray(value) ? value : []);
  const [search, setSearch] = useState('');
  const fieldRef = useRef(null);
  const isSkills = Array.isArray(value);

  useEffect(() => { if (!disabled) fieldRef.current?.focus(); }, [disabled]);

  if (isSkills) {
    const matches = taxonomy.filter(skill => skill.skill.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')));
    const unavailable = picked.filter(id => !taxonomy.some(skill => skill.id === id));
    const toggle = id => setPicked(current => (current.includes(id) ? current.filter(item => item !== id) : [...current, id]));
    return <div className="plan-composer plan-composer--skills">
      <input ref={fieldRef} type="search" className="plan-composer__search" aria-label="Buscar un área" placeholder="Buscar un área" value={search} onChange={event => setSearch(event.target.value)} disabled={disabled} />
      <div className="plan-composer__chips" role="group" aria-label={`${step.question} Elegidas: ${picked.length} de ${MAX_SKILLS}`}>
        {matches.map(skill => {
          const on = picked.includes(skill.id);
          return <button key={skill.id} type="button" className={`plan-composer__chip${on ? ' is-on' : ''}`} aria-pressed={on} disabled={disabled || (!on && picked.length >= MAX_SKILLS)} onClick={() => toggle(skill.id)}>
            {on && <Check size={13} aria-hidden="true" />}{skill.skill}
          </button>;
        })}
        {!matches.length && <p>No encontramos áreas con esa búsqueda.</p>}
      </div>
      {unavailable.length > 0 && <p className="plan-composer__note">{unavailable.length === 1 ? 'Un área que elegiste ya no está disponible; la quitamos.' : `${unavailable.length} áreas que elegiste ya no están disponibles; las quitamos.`}</p>}
      <div className="plan-composer__actions">
        <span>{picked.length - unavailable.length}/{MAX_SKILLS} elegidas</span>
        <Button type="button" size="sm" disabled={disabled} onClick={() => onAnswer(picked.filter(id => !unavailable.includes(id)))}>{picked.length - unavailable.length ? 'Listo' : 'Ninguna por ahora'}</Button>
      </div>
    </div>;
  }

  const required = !step.optional;
  const ready = required ? text.trim().length >= MIN_GOAL : true;
  const send = event => { event.preventDefault(); if (ready && !disabled) onAnswer(text.trim()); };
  return <form className="plan-composer" onSubmit={send}>
    <div className="plan-composer__box">
      <textarea ref={fieldRef} rows={1} maxLength={LIMITS[step.field]} value={text} disabled={disabled} aria-label={step.question} placeholder="Escribe tu respuesta…"
        onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) send(event); }} />
      <button type="submit" className="plan-composer__send" aria-label="Enviar respuesta" disabled={disabled || !ready || (step.optional && !text.trim())}><Send size={17} aria-hidden="true" /></button>
    </div>
    <div className="plan-composer__actions">
      <span>{required && !ready ? `Escribe al menos ${MIN_GOAL} caracteres` : 'Enter para enviar'}</span>
      {step.optional && !text.trim() && <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => onAnswer('')}>Omitir</Button>}
    </div>
  </form>;
}
