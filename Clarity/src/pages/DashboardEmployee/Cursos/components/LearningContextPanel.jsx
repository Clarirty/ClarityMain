import React, { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { Alert } from '@/components/feedback';
import { Check, Info, MessageCircleHeart, Pencil, X } from 'lucide-react';
import { useInFlight } from '@/hooks/useInFlight';
import { saveLearningContext, learningScope } from '../services/coursesService';
import PlanComposer, { MAX_SKILLS } from './PlanComposer';
import './LearningContextPanel.css';

/** Las preguntas, en orden. La primera es obligatoria (mínimo 10 caracteres); las demás se pueden omitir. */
const STEPS = [
  { field: 'goal_summary', question: '¿Qué quieres lograr?', hint: 'Por ejemplo: dominar Excel para mis reportes, o aprender a liderar un equipo.' },
  { field: 'project_context', question: '¿En qué proyecto o tarea lo usarías?', optional: true },
  { field: 'desired_outcome', question: '¿Qué resultado esperas conseguir?', optional: true },
  { field: 'interested_skill_ids', question: '¿Qué áreas te interesan?', hint: `Con estas elegimos tus sugerencias (hasta ${MAX_SKILLS}).`, optional: true },
];
const INTRO = 'Te hacemos unas preguntas cortas sobre tu plan de estudio personal. Con tus respuestas mejoramos el algoritmo que te sugiere cursos, y en «Tu espacio personal» verás los que van con tu plan.';
const OUTRO = '¡Gracias! Puedes cambiar esto cuando quieras: toca una respuesta para editarla. Cada vez que lo actualizas, tus sugerencias mejoran para ti. Se guarda solo en tu cuenta y no cambia lo que te pide tu cargo.';

const draftOf = context => ({
  goal_summary: context?.goal_summary || '',
  project_context: context?.project_context || '',
  desired_outcome: context?.desired_outcome || '',
  interested_skill_ids: context?.interested_skill_ids || [],
});
const isBlank = value => (Array.isArray(value) ? value.length === 0 : !value.trim());
const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** Cuántas áreas se ofrecen en la tarjeta; el resto se elige dentro del chat, con buscador. */
const CARD_SKILLS = 5;

const Bubble = ({ children, hint }) => <p className="plan-chat__bubble">{children}{hint && <small>{hint}</small>}</p>;
const Typing = () => <p className="plan-chat__bubble plan-chat__typing" role="status" aria-label="Escribiendo…"><span /><span /><span /></p>;

/**
 * LearningContextPanel — el plan de estudio personal: una tarjeta con las áreas que se quieren reforzar y un botón que
 * abre un chat corto. No es un bot: son
 * cuatro preguntas que aparecen una a una ("escribiendo…"), y las respuestas se guardan como contexto para sugerir
 * cursos (las áreas elegidas llenan "Tu espacio personal"). Con un plan guardado, el chat abre con las respuestas y
 * cada una se puede tocar para cambiarla.
 *
 * @param {number} typingMs - Cuánto "escribe" cada mensaje. 0 (o movimiento reducido): aparecen de inmediato.
 */
export default function LearningContextPanel({ context, learner, taxonomy, onSaved, onReload, typingMs = 750 }) {
  const panelId = useId();
  const launcherRef = useRef(null);
  const bodyRef = useRef(null);
  const delay = reducedMotion() ? 0 : typingMs;
  const [isOpen, setIsOpen] = useState(false);
  // Lo marcado en la tarjeta; entra a la conversación al abrirla.
  const [picked, setPicked] = useState(() => context?.interested_skill_ids || []);
  const [draft, setDraft] = useState(() => draftOf(context));
  // `step`: la pregunta en curso (STEPS.length = terminado). `reached`: hasta dónde llegó (para volver tras editar).
  const [step, setStep] = useState(context ? STEPS.length : 0);
  const [reached, setReached] = useState(context ? STEPS.length : 0);
  const [revealed, setRevealed] = useState(0);
  const { run, busy: isSaving } = useInFlight();
  const [error, setError] = useState(null);

  const introNow = !context && reached === 0;
  const incoming = [...(introNow ? [{ text: INTRO }] : []), step < STEPS.length ? { text: STEPS[step].question, hint: STEPS[step].hint } : { text: OUTRO }];
  const typing = revealed < incoming.length;

  // Cada mensaje nuevo "se escribe" un momento antes de aparecer.
  useEffect(() => {
    if (!isOpen || !typing) return undefined;
    const timer = setTimeout(() => setRevealed(count => count + 1), delay);
    return () => clearTimeout(timer);
  }, [isOpen, typing, revealed, delay]);
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [isOpen, step, revealed, error]);

  const goTo = (next, animate = true) => { setStep(next); setRevealed(animate && delay ? 0 : Infinity); };
  const open = () => {
    setDraft(previous => ({ ...previous, interested_skill_ids: picked }));
    setIsOpen(true);
    setRevealed(delay ? 0 : Infinity);
  };
  const cardSkills = [...taxonomy].sort((a, b) => Number(Boolean(context?.interested_skill_ids?.includes(b.id))) - Number(Boolean(context?.interested_skill_ids?.includes(a.id))))
    .slice(0, Math.max(CARD_SKILLS, context?.interested_skill_ids?.length || 0));
  const toggleSkill = id => setPicked(current => (current.includes(id) ? current.filter(item => item !== id) : [...current, id].slice(0, MAX_SKILLS)));
  const close = () => { setIsOpen(false); launcherRef.current?.focus(); };

  // Al responder sigue a la próxima pregunta; si estaba editando una respuesta, vuelve a donde iba.
  const answer = value => {
    setDraft(previous => ({ ...previous, [STEPS[step].field]: value }));
    const next = Math.max(reached, step + 1);
    setReached(next);
    goTo(next);
  };
  const edit = index => { setError(null); goTo(index, false); };

  const save = () => run(async () => {
    setError(null);
    try {
      const saved = await saveLearningContext({ ...draft, ...learningScope(learner), expected_version: context?.version || 0 });
      await onSaved(saved);
    } catch (cause) { setError(cause); }
  });

  const answerText = item => {
    const value = draft[item.field];
    if (Array.isArray(value)) return value.map(id => taxonomy.find(skill => skill.id === id)?.skill).filter(Boolean).join(' · ') || 'Ninguna por ahora';
    return value.trim() || 'Lo dejé en blanco';
  };
  const unchanged = JSON.stringify(draft) === JSON.stringify(draftOf(context));

  return <>
    <div className="plan-card">
      <strong>Tu plan personal</strong>
      <p>{context?.goal_summary ? `Tu contexto: ${context.goal_summary}` : 'Cuéntanos qué quieres lograr y te sugerimos cursos que vayan contigo.'}</p>
      {cardSkills.length > 0 && <>
        <span className="plan-card__label" id={`${panelId}-areas`}>Áreas que quieres reforzar</span>
        <div className="plan-card__chips" role="group" aria-labelledby={`${panelId}-areas`}>
          {cardSkills.map(skill => {
            const on = picked.includes(skill.id);
            return <button key={skill.id} type="button" className={`plan-composer__chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggleSkill(skill.id)}>
              {skill.skill}
            </button>;
          })}
        </div>
      </>}
      <div className="plan-card__actions">
        <Button ref={launcherRef} type="button" size="sm" className="plan-card__open" aria-expanded={isOpen} aria-controls={panelId} onClick={open}>{context ? 'Actualizar mi plan' : 'Armar mi plan'}</Button>
        <span>{picked.length} {picked.length === 1 ? 'área elegida' : 'áreas elegidas'}</span>
      </div>
    </div>
    {isOpen && <div className="learning-context-panel">
      <section id={panelId} className="learning-context-panel__card" role="dialog" aria-modal="false" aria-labelledby={`${panelId}-title`} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } }}>
      <header className="learning-context-panel__heading">
        <span className="learning-context-panel__avatar" aria-hidden="true"><MessageCircleHeart size={20} /></span>
        <div><h2 id={`${panelId}-title`}>Tu plan de estudio</h2><p>Para sugerirte cursos que vayan contigo</p></div>
        <button type="button" className="learning-context-panel__close" aria-label="Cerrar tu plan de estudio" onClick={close}><X size={19} /></button>
      </header>

      <div className="plan-chat" ref={bodyRef} aria-live="polite">
        {!introNow && <Bubble>{context ? '¡Hola de nuevo! Este es tu plan de estudio personal. ' : ''}{INTRO}</Bubble>}
        {STEPS.slice(0, step).map((item, index) => <React.Fragment key={item.field}>
          <Bubble>{item.question}</Bubble>
          <button type="button" className={`plan-chat__answer${isBlank(draft[item.field]) ? ' is-empty' : ''}`} onClick={() => edit(index)} title="Cambiar esta respuesta">
            <span>{answerText(item)}</span><Pencil size={13} aria-hidden="true" />
          </button>
        </React.Fragment>)}
        {incoming.slice(0, revealed).map(item => <Bubble key={item.text} hint={item.hint}>{item.text}</Bubble>)}
        {typing && <Typing />}
        {error && <Alert variant="danger" icon={<Info size={18} />}>{error.message}{error.code === 'LEARNING_CONTEXT_CONFLICT' && <Button type="button" variant="ghost" onClick={onReload}>Recargar mi plan y descartar estos cambios</Button>}{error.code === 'SESSION_SCOPE_CHANGED' && <Button type="button" variant="ghost" onClick={() => window.location.reload()}>Recargar página</Button>}</Alert>}
      </div>

      <footer className="learning-context-panel__footer">
        {step < STEPS.length
          ? <PlanComposer key={step} step={STEPS[step]} value={draft[STEPS[step].field]} taxonomy={taxonomy} disabled={typing} onAnswer={answer} />
          : <Button type="button" onClick={save} loading={isSaving} disabled={typing || unchanged || draft.goal_summary.trim().length < 10}>{context ? 'Guardar cambios' : 'Guardar mi plan'}</Button>}
      </footer>
    </section>

    </div>}
  </>;
}
