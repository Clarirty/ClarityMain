import React from "react";
import { CircleAlert } from "lucide-react";
import { Badge } from "@/components/ui";
import { CONTEXT_QUESTIONS } from "@/features/companyContext/questions";

/** Lo que la empresa respondió, pregunta por pregunta, en la versión que usan los cursos. */
export default function ContextAnswers({ answers }) {
  const answered = CONTEXT_QUESTIONS.filter((question) => answers?.[question.key]?.final).length;
  return (
    <section className="company-section" aria-labelledby="company-context-title">
      <header className="company-section__head">
        <h2 id="company-context-title">Contexto de la empresa</h2>
        <small>{answered} de {CONTEXT_QUESTIONS.length} respondidas</small>
      </header>
      <dl className="company-box company-answers">
        {CONTEXT_QUESTIONS.map((question) => (
          <div key={question.key}>
            <dt><span>{question.title}</span><small>{question.label}</small></dt>
            <dd>{answers?.[question.key]?.final || <Badge variant="warning"><CircleAlert size={12} aria-hidden="true" /> Falta completar</Badge>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
