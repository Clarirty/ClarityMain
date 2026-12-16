import React from "react";
import { Card, Button } from "@/components/ui";
import { CheckCircle2, ArrowRight, User, Briefcase, Layers, ListChecks, Sparkles, Building2 } from "lucide-react";
import { describeCompanyContext } from "../utils/describeCompanyContext";
import "@/features/laboratory/components/ExamPages.css";

const FOLLOW_UP = [
  { key: "weak", label: "Refuerza", hint: "Resultado bajo la vez anterior", tone: "amber" },
  { key: "developing", label: "Da seguimiento a", hint: "Dominio parcial", tone: "blue" },
  { key: "mastered", label: "Sube la exigencia en", hint: "Ya la domina", tone: "green" },
];

const Fact = ({ icon, label, value }) => (
  <div className="gen-ok__fact">
    <span className="gen-ok__fact-icon" aria-hidden="true">{icon}</span>
    <div>
      <span className="exam-pg__label">{label}</span>
      <strong title={value}>{value}</strong>
    </div>
  </div>
);

/**
 * Paso intermedio tras generar: resume el examen y confirma qué competencias
 * se evaluaron antes de pasar a revisar las preguntas.
 *
 * @param {{ name: string, count: number }[]} competencies
 * @param {{ hasHistory: boolean, weak: string[], developing: string[], mastered: string[] }} [adaptive]
 * @param {{ used: boolean, source: string, reason: string|null }} [context] si se usó el contexto de la empresa
 */
export const ExamGeneratedConfirm = ({ person, jobTitle, competencies, total, version, adaptive, context, onChangeSkills, onContinue }) => {
  const followUp = adaptive?.hasHistory ? FOLLOW_UP.filter(item => adaptive[item.key]?.length) : [];
  const companyContext = describeCompanyContext(context);

  return (
    <div className="exam-pg fade-in">
      <Card className="gen-ok">
        <header className="gen-ok__header">
          <span className="gen-ok__icon" aria-hidden="true"><CheckCircle2 size={28} /></span>
          <div>
            <h2 className="gen-ok__title">Ya generamos el examen diagnóstico</h2>
            <p className="exam-pg__muted">Revisa que las competencias sean las correctas antes de pasar a las preguntas.</p>
          </div>
        </header>

        <div className="gen-ok__facts">
          <Fact icon={<User size={18} />} label="Persona" value={person.full_name} />
          <Fact icon={<Briefcase size={18} />} label="Cargo" value={jobTitle} />
          <Fact icon={<Layers size={18} />} label="Versión" value={`Versión ${version}`} />
          <Fact icon={<ListChecks size={18} />} label="Contenido" value={`${total} preguntas · ${competencies.length} competencias`} />
          {companyContext && <Fact icon={<Building2 size={18} />} label="Contexto de la empresa" value={companyContext} />}
        </div>

        {followUp.length > 0 && (
          <section className="gen-ok__adaptive" aria-label="Cómo usa esta versión los resultados anteriores">
            <p className="gen-ok__section"><Sparkles size={16} aria-hidden="true" /> Esta versión usa lo ocurrido en las anteriores</p>
            <div className="gen-ok__adaptive-grid">
              {followUp.map(item => (
                <div key={item.key} className={`gen-ok__adaptive-col gen-ok__adaptive-col--${item.tone}`}>
                  <strong>{item.label}</strong>
                  <small>{item.hint}</small>
                  <ul>{adaptive[item.key].map(name => <li key={name}>{name}</li>)}</ul>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <p className="gen-ok__section">Competencias evaluadas <span>({competencies.length})</span></p>
          <div className="gen-ok__grid">
            {competencies.map(competency => (
              <div key={competency.name} className="gen-ok__skill">
                <CheckCircle2 size={18} aria-hidden="true" />
                <span>
                  <strong>{competency.name}</strong>
                  <small>{competency.count} {competency.count === 1 ? "pregunta" : "preguntas"}</small>
                </span>
              </div>
            ))}
          </div>
        </section>

        <footer className="gen-ok__footer">
          <p className="exam-pg__muted">¿Todo bien por aquí? Podrás editar cada pregunta en el siguiente paso.</p>
          <div className="gen-ok__actions">
            <Button variant="outline" onClick={onChangeSkills}>Cambiar competencias</Button>
            <Button onClick={onContinue} iconRight={<ArrowRight size={16} />}>Sí, revisar preguntas</Button>
          </div>
        </footer>
      </Card>
    </div>
  );
};
