import { useRef, useState } from "react";
import { useToast } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";
import * as api from "../services/laboratoryApi";

// Debe coincidir con MAX_SKILLS_PER_EXAM del backend (services/diagnostic/skillSelection.js).
export const MAX_SKILLS = 9;

const joinSpanish = items => (items.length > 1 ? `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}` : String(items[0] ?? ""));

const toPayloadQuestion = question => ({
  skill_id: question.skill_id,
  question: question.question || "",
  options: question.options,
  correct_index: question.correct_index,
  rationale: question.rationale || null,
  facet: question.facet || null,
  difficulty: question.difficulty || null,
});

/**
 * Examen en revisión (versión nueva o edición de la vigente): generación con Gemini, regeneración
 * por competencia, edición de preguntas y guardado. Cada acción pesada corre de a una: un doble
 * clic no genera ni guarda dos veces.
 *
 * `onSaved({ userId, backToEdit })` se llama tras guardar para que la pantalla vuelva donde estaba.
 */
export function useExamDraft({ taxonomyList, skillObjects, fetchExistingExams, setActiveTab, onSaved }) {
  const toast = useToast();
  const { run, isBusy } = useInFlight();
  const questionsEndRef = useRef(null);
  const [examDraft, setExamDraft] = useState(null);
  const [editableQuestions, setEditableQuestions] = useState([]);
  const [generationError, setGenerationError] = useState(null);
  const [regeneratingSkillId, setRegeneratingSkillId] = useState(null);
  const [retentionPrompt, setRetentionPrompt] = useState(null);
  const [returnTab, setReturnTab] = useState("list");

  const generate = ({ userId, title, skillIds, tabAfterCancel }) => run(async () => {
    if (!userId) { toast.error("Selecciona un trabajador."); return; }
    if (skillIds.length > MAX_SKILLS) { toast.error(`Un examen admite como máximo ${MAX_SKILLS} competencias. Quita las que sobren.`); return; }
    setGenerationError(null);
    try {
      const data = await api.generateExam({ userId, jobTitle: title, skillIds });
      setExamDraft({ examId: null, userId, jobTitle: title, skillIds, version: data.nextVersion, adaptive: data.adaptive, context: data.context });
      setEditableQuestions(data.questions);
      setReturnTab(tabAfterCancel);
      setActiveTab("confirm");
    } catch (err) {
      setGenerationError({ message: err.message, failedSkills: err.details?.failedSkills || [] });
    }
  }, "generate");

  const handleRegenerateSkill = skillId => run(async () => {
    setRegeneratingSkillId(skillId);
    try {
      const { questions } = await api.regenerateSkill({ userId: examDraft.userId, jobTitle: examDraft.jobTitle, skillId });
      setEditableQuestions(previous => {
        const firstIndex = previous.findIndex(question => question.skill_id === skillId);
        const rest = previous.filter(question => question.skill_id !== skillId);
        const at = firstIndex === -1 ? rest.length : Math.min(firstIndex, rest.length);
        return [...rest.slice(0, at), ...questions, ...rest.slice(at)];
      });
      toast.success("Preguntas de la competencia regeneradas.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRegeneratingSkillId(null);
    }
  }, "regenerate");

  const handleQuestionChange = (index, field, value) => setEditableQuestions(previous => previous.map((question, i) => (i === index ? { ...question, [field]: value } : question)));

  const handleOptionChange = (questionIndex, optionIndex, value) => setEditableQuestions(previous => previous.map((question, i) => {
    if (i !== questionIndex) return question;
    const options = [...question.options];
    options[optionIndex] = value;
    return { ...question, options };
  }));

  const handleAddQuestion = () => {
    // Hereda la competencia de la última pregunta; así nunca queda una pregunta sin competencia.
    const last = editableQuestions[editableQuestions.length - 1];
    const skill = last ? { id: last.skill_id, skill: last.skill_name } : (skillObjects(examDraft?.skillIds || [])[0] || taxonomyList[0]);
    setEditableQuestions(previous => [...previous, {
      question_id: null, skill_id: skill?.id || "", skill_name: skill?.skill || "Competencia",
      question: "", options: ["", "", "", ""], correct_index: 0, rationale: "",
    }]);
    setTimeout(() => questionsEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 100);
  };

  const handleDeleteQuestion = index => setEditableQuestions(previous => previous.filter((_, i) => i !== index));

  const handleSave = ({ confirmRetention = false } = {}) => run(async () => {
    if (!examDraft) return;
    if (editableQuestions.some(question => !question.question.trim() || question.options.some(option => !option.trim()))) {
      toast.error("Completa el texto de todas las preguntas y sus opciones antes de guardar.");
      return;
    }
    try {
      const result = await api.saveExam({
        examId: examDraft.examId, userId: examDraft.userId, jobTitle: examDraft.jobTitle, skillIds: examDraft.skillIds,
        questions: editableQuestions.map(toPayloadQuestion), confirmRetention,
      });
      setRetentionPrompt(null);
      const exams = await fetchExistingExams();
      const kept = (exams.find(exam => exam.user?.id === examDraft.userId)?.versions || []).map(version => version.version).sort((a, b) => a - b);
      if (result.deletedVersions?.length) {
        toast.success(`Versión ${joinSpanish(result.deletedVersions)} eliminada. Se conservan las versiones ${joinSpanish(kept)}.`);
      } else {
        toast.success(examDraft.examId ? "Cambios guardados en la versión vigente." : `Versión ${result.exam.version} guardada.`);
      }
      onSaved({ userId: examDraft.userId, backToEdit: returnTab === "edit" });
      setExamDraft(null);
      setEditableQuestions([]);
    } catch (err) {
      if (err.code === "RETENTION_CONFIRMATION_REQUIRED") setRetentionPrompt({ toDelete: err.details?.toDelete || [] });
      else toast.error(err.message);
    }
  }, "save");

  /** Abre la revisión de la versión vigente de una ficha para editarla. La lista no trae las preguntas: se piden aquí. */
  const startEditingCurrent = ficha => run(async () => {
    try {
      const detail = await api.getExamDetail(ficha.id);
      setExamDraft({ examId: ficha.id, userId: ficha.user.id, jobTitle: ficha.jobTitle, skillIds: ficha.skillIds, version: ficha.versions[0].version, adaptive: null });
      setEditableQuestions(detail.questions.map(question => ({
        question_id: question.id, skill_id: question.skill_id, skill_name: taxonomyList.find(item => item.id === question.skill_id)?.skill || question.skill_name || "Competencia",
        question: question.question, options: question.options, correct_index: question.correct_index,
        rationale: question.rationale || "", facet: question.facet, difficulty: question.difficulty,
      })));
      setReturnTab("edit");
      setActiveTab("review");
    } catch (err) {
      toast.error(err.message || "No pudimos abrir el examen.");
    }
  }, "open");

  const clearDraft = () => {
    setExamDraft(null);
    setEditableQuestions([]);
  };

  return {
    examDraft, editableQuestions, questionsEndRef, returnTab,
    isGenerating: isBusy("generate"), isSaving: isBusy("save"),
    generationError, setGenerationError, regeneratingSkillId, retentionPrompt, setRetentionPrompt,
    generate, handleRegenerateSkill, handleQuestionChange, handleOptionChange, handleAddQuestion, handleDeleteQuestion,
    handleSave, startEditingCurrent, clearDraft,
  };
}
