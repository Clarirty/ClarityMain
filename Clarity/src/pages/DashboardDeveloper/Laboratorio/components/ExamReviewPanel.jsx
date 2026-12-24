import React, { useState } from "react";
import { Button, SlideOver } from "@/components/ui";
import { useConfirm } from "@/components/feedback";
import { Pencil, Plus, Sparkles } from "lucide-react";
import { QuestionItem } from "./QuestionItem";
import "./ExamReviewPanel.css";

const groupBySkill = (questions) => {
  const groups = [];
  questions.forEach((question, index) => {
    let group = groups.find((item) => item.id === question.skill_id);
    if (!group) groups.push((group = { id: question.skill_id, name: question.skill_name || "Competencia", items: [] }));
    group.items.push({ question, index });
  });
  return groups;
};

/**
 * Revisión del examen antes de guardarlo: las preguntas agrupadas por competencia, cada una se
 * despliega para editarla y cada competencia se puede regenerar sola.
 */
export const ExamReviewPanel = ({
  draft, person, skills, taxonomyList, questions, questionsEndRef,
  isSaving, regeneratingSkillId,
  onQuestionChange, onOptionChange, onDeleteQuestion, onAddQuestion, onRegenerateSkill, onSave, onBack,
}) => {
  const groups = groupBySkill(questions);
  const busy = isSaving || Boolean(regeneratingSkillId);
  const { confirm, confirmDialog } = useConfirm();
  const [open, setOpen] = useState({});

  const deleteQuestion = async (index) => {
    const ok = await confirm({
      title: "Eliminar pregunta",
      level: 1,
      description: `Se quitará la pregunta ${index + 1} de este examen. El cambio queda cuando guardes el examen.`,
      confirmLabel: "Eliminar pregunta",
      tone: "danger",
    });
    if (ok) onDeleteQuestion(index);
  };

  const regenerate = async (group) => {
    const ok = await confirm({
      title: `Regenerar preguntas de ${group.name}`,
      level: 1,
      consequences: ["Se reemplazan las preguntas de esta competencia en el borrador.", "Tus ediciones en ellas se pierden.", "Las otras competencias no cambian."],
      confirmLabel: "Regenerar",
    });
    if (ok) onRegenerateSkill(group.id);
  };

  // El selector de cada pregunta usa las competencias reales del examen, no solo la biblioteca,
  // para que lo que se ve seleccionado sea siempre lo que se guarda.
  const skillChoices = [
    ...groups.map((group) => ({ id: group.id, skill: group.name })),
    ...skills.filter((skill) => !groups.some((group) => group.id === skill.id)),
  ];

  const footer = (
    <>
      <Button variant="ghost" iconLeft={<Plus size={16} />} onClick={onAddQuestion} disabled={busy}>Añadir pregunta</Button>
      <Button variant="secondary" onClick={onBack} disabled={busy}>Cerrar</Button>
      <Button onClick={() => onSave()} loading={isSaving} disabled={Boolean(regeneratingSkillId) || questions.length === 0}>
        {draft.examId ? `Guardar cambios (versión ${draft.version})` : `Guardar examen (versión ${draft.version})`}
      </Button>
    </>
  );

  return (
    <SlideOver isOpen onClose={busy ? () => {} : onBack} size="lg" title="Revisar examen" description={`Versión ${draft.version} · ${questions.length} preguntas`} footer={footer}>
      <p className="review-intro">
        {[person.full_name, draft.jobTitle, person.company].filter(Boolean).join(" · ")}. Revisa por competencia antes de guardar.
      </p>

      {groups.map((group) => (
        <section className="review-group" key={group.id} aria-label={group.name}>
          <header>
            <h4>{group.name}</h4>
            <Button variant="secondary" size="sm" iconLeft={<Sparkles size={14} />} onClick={() => regenerate(group)} loading={regeneratingSkillId === group.id} disabled={busy} aria-label={`Regenerar las preguntas de ${group.name}`}>
              {regeneratingSkillId === group.id ? "Generando…" : "Regenerar con IA"}
            </Button>
          </header>
          <ol>
            {group.items.map(({ question, index }, position) => {
              const key = question.question_id || index;
              // Una pregunta nueva (todavía sin texto) se abre sola.
              const expanded = open[key] ?? !question.question;
              return (
                <li key={key}>
                  <div className="review-row">
                    <p>{position + 1}. {question.question || "Pregunta nueva"}</p>
                    <button type="button" aria-expanded={expanded} aria-label={`Editar la pregunta ${index + 1}`} onClick={() => setOpen((current) => ({ ...current, [key]: !expanded }))}>
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                  </div>
                  {expanded && (
                    <QuestionItem
                      question={question}
                      qIdx={index}
                      taxonomyList={taxonomyList}
                      resolvedDataSkills={skillChoices}
                      onQuestionChange={onQuestionChange}
                      onOptionChange={onOptionChange}
                      onDeleteQuestion={onDeleteQuestion ? deleteQuestion : undefined}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <div ref={questionsEndRef} />
      {confirmDialog}
    </SlideOver>
  );
};
