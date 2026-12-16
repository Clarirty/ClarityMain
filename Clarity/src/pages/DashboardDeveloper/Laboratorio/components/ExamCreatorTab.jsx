import React from "react";
import { Card, Button } from "@/components/ui";
import { Input, Select } from "@/components/form";
import { Cpu, Sparkles, Database, Plus, FlaskConical, Check, Info, X } from "lucide-react";
import { Alert } from "@/components/feedback";
import { MAX_SKILLS } from "../hooks/useExamDraft";

export const ExamCreatorTab = ({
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
  onGenerateExam
}) => {
  const currentSkillsCount = resolvedData?.skills?.length || 0;

  return (
    <div className="lab-creator-view fade-in">
      <div className="lab-main-col">
          {/* PASO 1: Cargo Laboral & Trabajador */}
          <Card className="lab-step-card">
            <div className="lab-step-header">
              <div className="step-badge">Paso 1</div>
              <div>
                <h3 className="step-title">Ingresar cargo y trabajador</h3>
                <p className="step-subtitle">Selecciona el trabajador y escribe su cargo laboral.</p>
              </div>
            </div>

            <form onSubmit={onResolveSkills} className="lab-step-form">
              <div className="lab-step-form-grid">
                <Select
                  label="Trabajador (Usuario / Admin) *"
                  placeholder={availableUsers.length === 0 ? "Todos los usuarios ya tienen carnet" : "Selecciona un usuario…"}
                  options={availableUsers.map(u => ({ label: `${u.full_name} (${u.role?.name || u.role || 'Usuario'})`, value: u.id }))}
                  value={selectedUserId}
                  onChange={setSelectedUserId}
                />

                <Input
                  label="Cargo laboral *"
                  placeholder="Ej: Analista de datos, Gerente…"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  fullWidth
                />
              </div>

              <div className="lab-step-form-actions">
                <Button
                  variant="primary"
                  size="md"
                  type="submit"
                  disabled={isResolving || !jobTitle.trim() || !selectedUserId || availableUsers.length === 0}
                  iconLeft={<Cpu size={16} />}
                >
                  {isResolving ? "Resolviendo…" : "Resolver"}
                </Button>
              </div>
            </form>
          </Card>

          {/* PASO 2: habilidades diagnósticas por cargo */}
          {resolvedData && (
            <Card className="lab-step-card fade-in">
              <div className="lab-step-header">
                <div className="step-badge">Paso 2</div>
                <div className="lab-step-header__main">
                  <div className="title-with-badge">
                    <h3 className="step-title">Habilidades diagnósticas por cargo</h3>
                    <span className={`source-badge ${resolvedData.source}`}>
                      {resolvedData.isCached ? <Database size={14} /> : <Sparkles size={14} />}
                      {resolvedData.isCached ? "Caché BD" : resolvedData.source === "gemini" ? "Gemini IA" : "Sugerencia local"}
                    </span>
                  </div>
                  <p className="step-subtitle">
                    Selecciona o modifica las habilidades diagnósticas sugeridas (máx. {MAX_SKILLS}).
                  </p>
                </div>
              </div>

              {/* Buscar en la biblioteca: solo visible si hay menos del máximo de habilidades */}
              {currentSkillsCount < MAX_SKILLS && (
                <div className="lab-library-inline-box">
                  <div className="lab-library-inline-row">
                    <div className="lab-library-inline-select">
                      <Select
                        placeholder="Selecciona una habilidad de la biblioteca para agregar…"
                        options={taxonomyList.map(t => ({
                          label: `[${t.category}] ${t.skill}`,
                          value: t.id
                        }))}
                        value={selectedLibrarySkillId}
                        onChange={setSelectedLibrarySkillId}
                      />
                    </div>
                    <Button
                      variant="primary"
                      size="md"
                      onClick={onAddSkillFromLibrary}
                      disabled={!selectedLibrarySkillId}
                      iconLeft={<Plus size={16} />}
                      className="lab-library-inline-add"
                    >
                      Agregar
                    </Button>
                  </div>
                </div>
              )}

              {/* Grilla de habilidades */}
              <div className="skills-checklist">
                {(resolvedData.skills || []).map((skill) => (
                  <div key={skill.id} className="skill-check-item checked">
                    {/* Chulito netamente decorativo */}
                    <div className="check-box">
                      <Check size={14} className="check-icon" aria-hidden="true" />
                    </div>

                    <div className="skill-info">
                      <div className="skill-top">
                        <span className="skill-name">{skill.skill}</span>
                        {skill.categoryName && <span className="category-pill">{skill.categoryName}</span>}
                      </div>
                      <p className="skill-desc">{skill.description}</p>
                    </div>

                    {/* Botón único para eliminar la habilidad */}
                    <button
                      type="button"
                      className="btn-remove-skill"
                      onClick={() => onRemoveSkillFromList(skill.id)}
                      title="Eliminar habilidad"
                      aria-label={`Quitar ${skill.skill}`}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Pie de Paso 2: Conteo y Botón Principal "Generar Examen" */}
              <div className="lab-step-actions lab-step-actions--footer">
                <span className="selected-count">
                  <strong>{currentSkillsCount}</strong> de {MAX_SKILLS} habilidades activas
                </span>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={onGenerateExam}
                  disabled={isGenerating || selectedSkillIds.length === 0 || !selectedUserId}
                  iconLeft={<FlaskConical size={18} />}
                >
                  {isGenerating ? "Generando examen…" : "Generar examen"}
                </Button>
              </div>
              {isGenerating && (
                <p className="selected-count lab-step-note" role="status">
                  Gemini diseña cada pregunta a la medida del cargo. Suele tardar menos de un minuto.
                </p>
              )}
              {generationError && (
                <Alert variant="danger" icon={<Info size={18} />} className="lab-step-note">
                  {generationError.message}
                </Alert>
              )}
            </Card>
          )}
        </div>
    </div>
  );
};
