import React, { useId } from 'react';
import { ClipboardCheck, EyeOff, Lightbulb } from 'lucide-react';
import './CoursePublicationFields.css';

/** Opciones (radio) en lista vertical, cada una con ícono, nombre y explicación. */
export function ChoiceGroup({ legend, name, value, choices, onChoose }) {
  return (
    <fieldset className="course-publication__fieldset">
      <legend>{legend}</legend>
      <div className="course-publication__choices">
        {choices.map(choice => (
          <label key={choice.value} className={`course-publication__choice ${value === choice.value ? 'is-selected' : ''}`}>
            <input type="radio" name={name} value={choice.value} checked={value === choice.value} onChange={() => onChoose(choice.value)} />
            {choice.icon}
            <span><strong>{choice.label}</strong><small>{choice.description}</small></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const MODE_CHOICES = [
  { value: 'suggested', label: 'Sugerencia', description: 'Aparece en el catálogo de todas las personas de tu organización. El plazo cuenta si se le asigna a alguien.', icon: <Lightbulb size={18} aria-hidden="true" /> },
  { value: 'mandatory', label: 'Obligatorio para todos', description: 'Se asigna a todas las personas, también a quienes entren después.', icon: <ClipboardCheck size={18} aria-hidden="true" /> },
  { value: 'unlisted', label: 'No listado', description: 'No aparece en el catálogo. Solo lo reciben, como obligatorio, los grupos y personas que elijas.', icon: <EyeOff size={18} aria-hidden="true" /> },
];

/** Cómo llega un curso a la gente de la empresa: sugerencia, obligatorio para todos o no listado. */
export default function CourseModeChoices({ value, onChoose, legend = '¿Cómo llega a las personas?' }) {
  const name = useId();
  return <ChoiceGroup legend={legend} name={name} value={value} choices={MODE_CHOICES} onChoose={onChoose} />;
}
