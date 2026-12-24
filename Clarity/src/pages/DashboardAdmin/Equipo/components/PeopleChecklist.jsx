import React from "react";
import "./PeopleChecklist.css";

/**
 * Lista con borde y casillas para elegir personas (asignar curso y armar grupos).
 *
 * @param {{ id: string, name: string, detail?: string }[]} people
 * @param {(id: string) => boolean} isChecked
 * @param {(id: string) => void} onToggle
 */
const PeopleChecklist = ({ people, isChecked, onToggle }) => (
  <div className="people-list">
    {people.map(person => (
      <label key={person.id} className="people-list__row">
        <input type="checkbox" checked={isChecked(person.id)} onChange={() => onToggle(person.id)} />
        <span><strong>{person.name}</strong><small>{person.detail}</small></span>
      </label>
    ))}
  </div>
);

export default PeopleChecklist;
