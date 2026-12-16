import React from "react";
import { Card, Button } from "@/components/ui";
import { useConfirm } from "@/components/feedback";
import { Plus, RefreshCw, ArrowLeft, Save } from "lucide-react";
import { QuestionItem } from "./QuestionItem";
import "@/features/laboratory/components/ExamPages.css";

/**
 * Página de revisión del examen (parecida al editor de cursos): panel con la
 * persona y sus competencias a la izquierda, preguntas editables a la derecha.
 */
export const ExamReviewPage = ({
  draft, person, skills, taxonomyList, questions, questionsEndRef,
  isSaving, regeneratingSkillId,
  onQuestionChange, onOptionChange, onDeleteQuestion, onAddQuestion, onRegenerateSkill, onSave, onBack,
}) => {
  const competencies = [];
  for (const question of questions) {
    const existing = competencies.find(item => item.id === question.skill_id);
    if (existing) existing.count += 1;
    else competencies.push({ id: question.skill_id, name: question.skill_name || "Competencia", count: 1 });
  }
  const busy = isSaving || Boolean(regeneratingSkillId);
  const { confirm, confirmDialog } = useConfirm();
  const deleteQuestion = async (index) => {
    const ok = await confirm({
      title: "Eliminar pregunta",
      description: `Se quitará la pregunta ${index + 1} de este examen. El cambio queda cuando guardes el examen.`,
      confirmLabel: "Eliminar pregunta",
      tone: "danger",
    });
    if (ok) onDeleteQuestion(index);
  };
  // El selector de cada pregunta usa las competencias reales del examen, no solo la biblioteca,
  // para que lo que se ve seleccionado sea siempre lo que se guarda.
  const skillChoices = [
    ...competencies.map(competency => ({ id: competency.id, skill: competency.name })),
    ...skills.filter(skill => !competencies.some(competency => competency.id === skill.id)),
  ];

  return (
    <div className="exam-pg fade-in">
      <div className="exam-pg__review">
        <aside className="exam-pg__side">
          <Card className="exam-pg__side-card">
            <p className="exam-pg__label">Persona</p>
            <h3 className="exam-pg__name">{person.full_name}</h3>
            <p className="exam-pg__muted">{draft.jobTitle}{person.company ? <><br />{person.company}</> : null}</p>
            <p className="exam-pg__muted">Versión {draft.version} · {questions.length} preguntas</p>
          </Card>
          <Card className="exam-pg__side-card">
            <p className="exam-pg__label">Competencias</p>
            <ul className="exam-pg__skill-list">
              {competencies.map(competency => (
                <li key={competency.id}>
                  <span><strong>{competency.name}</strong><small>{competency.count} {competency.count === 1 ? "pregunta" : "preguntas"}</small></span>
                  <button
                    type="button" className="exam-pg__icon-btn" disabled={busy}
                    onClick={() => onRegenerateSkill(competency.id)}
                    title="Regenerar las preguntas de esta competencia con Gemini"
                    aria-label={`Regenerar las preguntas de ${competency.name}`}
                  >
                    <RefreshCw size={15} className={regeneratingSkillId === competency.id ? "exam-pg__spin" : undefined} />
                  </button>
                </li>
              ))}
            </ul>
            {regeneratingSkillId && <p className="exam-pg__muted" role="status">Gemini está regenerando las preguntas. Suele tardar unos segundos.</p>}
          </Card>
        </aside>

        <main className="exam-pg__main">
          <div className="exam-pg__questions">
            {questions.map((question, index) => (
              <QuestionItem
                key={question.question_id || `${question.skill_id}-${index}`}
                question={question}
                qIdx={index}
                taxonomyList={taxonomyList}
                resolvedDataSkills={skillChoices}
                onQuestionChange={onQuestionChange}
                onOptionChange={onOptionChange}
                onDeleteQuestion={onDeleteQuestion ? deleteQuestion : undefined}
              />
            ))}
            <div ref={questionsEndRef} />
          </div>

          <div className="exam-pg__footer">
            <Button variant="ghost" iconLeft={<ArrowLeft size={16} />} onClick={onBack} disabled={busy}>Volver</Button>
            <div className="exam-pg__footer-actions">
              <Button variant="outline" iconLeft={<Plus size={16} />} onClick={onAddQuestion} disabled={busy}>Añadir pregunta</Button>
              <Button iconLeft={<Save size={16} />} onClick={() => onSave()} loading={isSaving} disabled={Boolean(regeneratingSkillId) || questions.length === 0}>
                {draft.examId ? `Guardar cambios (versión ${draft.version})` : `Guardar examen (versión ${draft.version})`}
              </Button>
            </div>
          </div>
        </main>
      </div>
      {confirmDialog}
    </div>
  );
};
