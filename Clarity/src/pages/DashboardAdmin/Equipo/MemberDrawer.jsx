import React from 'react';
import { Badge, Button, SlideOver } from '@/components/ui';
import { Select } from '@/components/form';
import { MemberStreakCard } from './MemberStreak';
import { initials, statusOf } from './teamStatus';
import './MemberDrawer.css';

const THRESHOLD = 70;

/** Cuatro bloques que resumen un puntaje de 0 a 100. */
const Meter = ({ score }) => (
  <span className={`team-meter${score >= THRESHOLD ? '' : ' is-low'}`}>
    {[0, 1, 2, 3].map(index => <i key={index} className={index < Math.ceil(score / 25) ? 'is-on' : ''} aria-hidden="true" />)}
    <b>{score}%</b>
  </span>
);

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/**
 * Ficha de la persona: cargo (con guardar en el pie), actividad de aprendizaje, competencias y racha.
 * Se monta siempre; se abre cuando hay `member`.
 */
export default function MemberDrawer({ member, onClose, streak, positions, positionsError, cargoDraft, onCargoChange, onSaveCargo, saving, onRequestPosition, canAssign, onAssign }) {
  const status = member && statusOf(member);
  const StatusIcon = status?.icon;
  const known = positions.some(position => position.name === cargoDraft);
  const skills = member?.skills?.length ? member.skills : member?.gaps || [];
  const diagnostic = member && (member.diagnostic.pending ? 'Pendiente' : member.diagnostic.score === null ? 'Sin resultado' : `${member.diagnostic.score}%`);

  return (
    <SlideOver isOpen={Boolean(member)} onClose={onClose} title="Ficha de la persona"
      footer={member && <>
        <Button variant="outline" type="button" onClick={onClose}>Cerrar</Button>
        <Button type="submit" form="team-cargo-form" loading={saving} disabled={!known || cargoDraft === member.cargo}>Guardar cambios</Button>
      </>}>
      {member && <div className="team-profile">
        <div className="team-profile__summary">
          <span className="team-member__avatar">{initials(member.name)}</span>
          <div><strong>{member.name}</strong><span>{member.role === 'Admin' ? 'Administración' : member.email}</span></div>
        </div>
        <div><Badge variant={status.variant} dot={false}><StatusIcon size={12} aria-hidden="true" /> {status.label}</Badge></div>

        <form id="team-cargo-form" className="team-profile__cargo" onSubmit={onSaveCargo}>
          <Select label="Cargo" value={known ? cargoDraft : ''} onChange={onCargoChange} placeholder="Selecciona un cargo" options={positions.map(position => ({ value: position.name, label: position.name }))} disabled={saving || positionsError} />
          <p>{positionsError ? 'No pudimos cargar los cargos. Vuelve a abrir Equipo.' : 'Cambiar el cargo cambia la meta.'}</p>
          <button type="button" className="team-profile__request" onClick={onRequestPosition}>Solicitar otro cargo</button>
          {member.diagnostic.reassessmentRequired && <p className="team-profile__reassessment">El diagnóstico anterior corresponde a otro cargo. Se necesita una nueva evaluación de habilidades.</p>}
        </form>

        <section>
          <header className="team-profile__head">
            <h3>Actividad de aprendizaje</h3>
            {canAssign && <Button variant="outline" size="sm" type="button" onClick={onAssign}>Asignar curso</Button>}
          </header>
          <dl>
            <div><dt>Cursos completados</dt><dd><strong>{member.courses.completed} de {member.courses.total}</strong></dd></div>
            <div><dt>En curso</dt><dd>{plural(member.courses.active, 'curso', 'cursos')}</dd></div>
            <div><dt>Vencidos</dt><dd>{plural(member.courses.overdue, 'curso', 'cursos')}</dd></div>
            <div><dt>Diagnóstico</dt><dd>{diagnostic}</dd></div>
            {streak && <div><dt>Racha actual</dt><dd>{plural(streak.current, 'día', 'días')}</dd></div>}
          </dl>
        </section>

        <section>
          <header className="team-profile__head"><h3>Competencias y puntaje</h3></header>
          {skills.length ? <ul className="team-profile__skills">
            {skills.map(skill => <li key={skill.id}>
              <span><strong>{skill.name}</strong><small>{skill.score >= THRESHOLD ? 'En meta' : `Meta ${THRESHOLD}%`}</small></span>
              <Meter score={skill.score} />
            </li>)}
          </ul> : <p className="team-profile__none">Todavía no hay resultados de diagnóstico para mostrar.</p>}
        </section>

        <MemberStreakCard memberId={member.id} />
      </div>}
    </SlideOver>
  );
}
