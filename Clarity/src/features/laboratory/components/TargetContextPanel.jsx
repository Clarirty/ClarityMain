import React from "react";
import { Card, InlineEmpty } from "@/components/ui";
import { Spinner } from "@/components/feedback";
import { Building2, Compass, FileText, Layers, Target } from "lucide-react";
import { CONTEXT_QUESTIONS } from "@/features/companyContext/questions";
import { formatExamDate } from "./examFormat";
import "./TargetDossier.css";

/**
 * TargetContextPanel — explica de solo lectura el contexto personal y empresarial
 * tomado en cuenta para este examen diagnóstico (objetivo del trabajador y
 * respuestas del cuestionario de la empresa).
 */
export const TargetContextPanel = ({ targetContext, isLoading }) => {
  const personal = targetContext?.personalContext;
  const company = targetContext?.companyContext;

  const companyItems = CONTEXT_QUESTIONS
    .map(question => ({ ...question, text: company?.answers?.[question.key]?.final || "" }))
    .filter(item => item.text);

  const companyMeta = [company?.details?.industry, company?.details?.location].filter(Boolean);

  return (
    <Card className="exam-pg__card exam-dossier__card">
      <div className="exam-dossier__card-top">
        <div className="exam-dossier__section-head">
          <span className="exam-dossier__section-icon" aria-hidden="true">
            <Compass size={16} />
          </span>
          <div>
            <p className="exam-pg__label">Por qué recibe este examen</p>
            <h4 className="exam-dossier__section-title">Contexto del trabajador y su empresa</h4>
          </div>
        </div>
      </div>

      {personal?.goalSummary && (
        <div className="exam-dossier__goal">
          <div className="exam-dossier__goal-head">
            <Target size={15} aria-hidden="true" />
            <strong>Objetivo personal de aprendizaje</strong>
          </div>
          <p>{personal.goalSummary}</p>
          {personal.desiredOutcome && (
            <small>Resultado esperado: {personal.desiredOutcome}</small>
          )}
        </div>
      )}

      <div className="exam-dossier__company">
        <div className="exam-dossier__company-head">
          <div className="exam-dossier__company-title">
            <Building2 size={15} aria-hidden="true" />
            <strong>Cuestionario de la empresa</strong>
          </div>
          <div className="exam-dossier__company-meta">
            {companyMeta.map(item => <span key={item} className="exam-dossier__pill">{item}</span>)}
            {company?.updatedAt && <span className="exam-pg__muted">Actualizado el {formatExamDate(company.updatedAt)}</span>}
          </div>
        </div>

        {isLoading ? (
          <div className="exam-dossier__loading"><Spinner /> <span className="exam-pg__muted">Cargando contexto de la empresa…</span></div>
        ) : companyItems.length > 0 ? (
          <div className="exam-dossier__company-grid">
            {companyItems.map(({ key, title, icon, text }) => (
              <article key={key} className="exam-dossier__company-item">
                <header>
                  {React.createElement(icon, { size: 14, "aria-hidden": true })}
                  <span>{title}</span>
                </header>
                <p>{text}</p>
              </article>
            ))}
          </div>
        ) : (
          <InlineEmpty icon={<FileText size={14} />}>
            La empresa aún no ha completado su cuestionario de contexto.
          </InlineEmpty>
        )}
      </div>
    </Card>
  );
};

/**
 * SkillsSummaryCard — grilla uniforme de solo lectura con todas las
 * competencias evaluadas, su categoría y su descripción.
 */
export const SkillsSummaryCard = ({ skills = [] }) => (
  <Card className="exam-pg__card exam-dossier__card">
    <div className="exam-dossier__card-top">
      <div className="exam-dossier__section-head">
        <span className="exam-dossier__section-icon" aria-hidden="true">
          <Layers size={16} />
        </span>
        <div>
          <p className="exam-pg__label">Competencias evaluadas ({skills.length})</p>
          <h4 className="exam-dossier__section-title">Habilidades incluidas en el diagnóstico</h4>
        </div>
      </div>
    </div>

    {skills.length === 0 ? (
      <InlineEmpty icon={<Layers size={14} />}>No hay competencias registradas en esta ficha.</InlineEmpty>
    ) : (
      <div className="exam-dossier__skills-grid">
        {skills.map(skill => {
          const category = skill.category || skill.categoryName || "General";
          const subcategory = skill.subcategory || skill.subcategoryName || "";
          return (
            <article key={skill.id} className="exam-dossier__skill-card">
              <div className="exam-dossier__skill-badges">
                <span className="exam-dossier__cat-pill">{category}</span>
                {subcategory && subcategory !== category && (
                  <span className="exam-dossier__subcat">{subcategory}</span>
                )}
              </div>
              <strong className="exam-dossier__skill-name">{skill.skill}</strong>
              {skill.description && <p className="exam-dossier__skill-desc">{skill.description}</p>}
            </article>
          );
        })}
      </div>
    )}
  </Card>
);
