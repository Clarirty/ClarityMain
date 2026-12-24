import React, { useState } from "react";
import { Alert, Modal } from "@/components/feedback";
import { Button, Badge } from "@/components/ui";
import { Input, Select } from "@/components/form";
import { Plus, Sparkles, X } from "lucide-react";
import { MAX_SKILLS } from "../hooks/useExamDraft";
import CreatorSteps from "./CreatorSteps";
import { ExamGeneratedConfirm } from "./ExamGeneratedConfirm";
import "./ExamCreatorDialog.css";

const sourceLabel = (data) => (data.isCached ? "Caché BD" : data.source === "gemini" ? "Gemini IA" : "Sugerencia local");

/**
 * «Crear examen» en un diálogo de tres pasos: trabajador y cargo, habilidades y generación.
 * `confirm` trae los datos del examen ya generado (último paso); sin él se muestran los dos primeros.
 */
export const ExamCreatorDialog = ({
  confirm,
  jobTitle, setJobTitle,
  availableUsers = [],
  selectedUserId, setSelectedUserId,
  isResolving,
  resolvedData,
  selectedSkillIds,
  taxonomyList,
  selectedLibrarySkillId, setSelectedLibrarySkillId,
  isGenerating,
  generationError,
  onResolveSkills,
  onRemoveSkillFromList,
  onAddSkillFromLibrary,
  onGenerateExam,
  onClose,
}) => {
  // Con las habilidades ya resueltas se está en el paso 2; «Atrás» vuelve al 1 sin perderlas.
  const [editingFirst, setEditingFirst] = useState(false);
  const skills = resolvedData?.skills || [];
  const step = confirm || isGenerating ? 3 : resolvedData && !editingFirst ? 2 : 1;

  const handleContinue = (event) => {
    setEditingFirst(false);
    onResolveSkills(event);
  };

  return (
    <Modal isOpen onClose={onClose} title="Crear examen" size="md" hideClose={isGenerating} closeOnOverlay={false} closeOnEscape={!isGenerating}>
      <CreatorSteps current={step} />

      {confirm && <ExamGeneratedConfirm {...confirm} />}

      {!confirm && isGenerating && (
        <Alert variant="info" title="Generando preguntas…">
          <span role="status">Gemini diseña cada pregunta a la medida del cargo. Suele tardar menos de un minuto.</span>
        </Alert>
      )}

      {step === 1 && (
        <form onSubmit={handleContinue} className="modal-form">
          <Select
            label="Trabajador (Usuario / Admin) *"
            placeholder={availableUsers.length === 0 ? "Todos los usuarios ya tienen carnet" : "Selecciona un usuario…"}
            options={availableUsers.map((u) => ({ label: `${u.full_name} (${u.role?.name || u.role || "Usuario"})`, value: u.id }))}
            value={selectedUserId}
            onChange={setSelectedUserId}
          />
          <Input label="Cargo laboral *" placeholder="Ej: Analista de datos, Gerente…" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} fullWidth />
          <div className="modal-actions">
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={isResolving} disabled={!jobTitle.trim() || !selectedUserId || availableUsers.length === 0}>
              {isResolving ? "Resolviendo…" : "Continuar"}
            </Button>
          </div>
        </form>
      )}

      {step === 2 && (
        <div className="modal-form">
          <div className="creator-skills__head">
            <p>Habilidades diagnósticas del cargo: {skills.length} de {MAX_SKILLS}.</p>
            <Badge variant="info">{sourceLabel(resolvedData)}</Badge>
          </div>

          <ul className="creator-skills">
            {skills.map((skill) => (
              <li key={skill.id}>
                <span>
                  <strong>{skill.skill}</strong>
                  {skill.categoryName && <small>{skill.categoryName}</small>}
                </span>
                <button type="button" onClick={() => onRemoveSkillFromList(skill.id)} title="Eliminar habilidad" aria-label={`Quitar ${skill.skill}`}>
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          {skills.length < MAX_SKILLS && (
            <div className="creator-skills__add">
              <Select
                ariaLabel="Agregar una habilidad de la biblioteca"
                placeholder="Agregar desde la taxonomía…"
                options={taxonomyList.map((t) => ({ label: `[${t.category}] ${t.skill}`, value: t.id }))}
                value={selectedLibrarySkillId}
                onChange={setSelectedLibrarySkillId}
              />
              <Button variant="secondary" onClick={onAddSkillFromLibrary} disabled={!selectedLibrarySkillId} iconLeft={<Plus size={16} />}>Agregar</Button>
            </div>
          )}

          {generationError && <Alert variant="danger">{generationError.message}</Alert>}

          <div className="modal-actions">
            <Button variant="ghost" onClick={() => setEditingFirst(true)}>Atrás</Button>
            <Button onClick={onGenerateExam} disabled={selectedSkillIds.length === 0 || !selectedUserId} iconLeft={<Sparkles size={16} />}>Generar examen</Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
