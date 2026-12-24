import React from "react";
import { Button } from "@/components/ui";
import { Alert } from "@/components/feedback";
import { describeCompanyContext } from "../utils/describeCompanyContext";

const FOLLOW_UP = [
  { key: "weak", label: "Refuerza", hint: "Resultado bajo la vez anterior" },
  { key: "developing", label: "Da seguimiento a", hint: "Dominio parcial" },
  { key: "mastered", label: "Sube la exigencia en", hint: "Ya la domina" },
];

/**
 * Último paso de «Crear examen»: resume lo generado y confirma qué competencias
 * se evaluaron antes de pasar a revisar las preguntas.
 *
 * @param {{ name: string, count: number }[]} competencies
 * @param {{ hasHistory: boolean, weak: string[], developing: string[], mastered: string[] }} [adaptive]
 * @param {{ used: boolean, source: string, reason: string|null }} [context] si se usó el contexto de la empresa
 */
export const ExamGeneratedConfirm = ({ person, jobTitle, competencies, total, version, adaptive, context, onChangeSkills, onContinue }) => {
  const followUp = adaptive?.hasHistory ? FOLLOW_UP.filter((item) => adaptive[item.key]?.length) : [];
  const companyContext = describeCompanyContext(context);
  const facts = [
    ["Persona", person.full_name],
    ["Cargo", jobTitle],
    ["Versión", `Versión ${version}`],
    ["Contexto de la empresa", companyContext],
  ].filter(([, value]) => value);

  return (
    <div className="modal-form">
      <Alert variant="success" title="Examen generado">
        {total} preguntas en {competencies.length} {competencies.length === 1 ? "competencia" : "competencias"}. Queda sin guardar hasta que lo revises.
      </Alert>

      <dl className="gen-facts">
        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>

      {followUp.length > 0 && (
        <section className="gen-adaptive" aria-label="Cómo usa esta versión los resultados anteriores">
          <p className="gen-section">Esta versión usa lo ocurrido en las anteriores</p>
          {followUp.map((item) => (
            <div key={item.key}>
              <strong>{item.label}</strong> <small>· {item.hint}</small>
              <ul>{adaptive[item.key].map((name) => <li key={name}>{name}</li>)}</ul>
            </div>
          ))}
        </section>
      )}

      <section className="gen-skills">
        <p className="gen-section">Competencias evaluadas ({competencies.length})</p>
        <ul>
          {competencies.map((competency) => (
            <li key={competency.name}>{competency.name} · {competency.count} {competency.count === 1 ? "pregunta" : "preguntas"}</li>
          ))}
        </ul>
      </section>

      <div className="modal-actions">
        <Button variant="secondary" onClick={onChangeSkills}>Cambiar competencias</Button>
        <Button onClick={onContinue}>Revisar examen</Button>
      </div>
    </div>
  );
};
