import React, { useEffect, useRef, useState } from "react";
import { SectionHeader } from "@/components/layout";
import { Button, SlideOver, Tabs } from "@/components/ui";
import { ConfirmActionModal } from "@/components/feedback";
import { Plus, ArrowLeft } from "lucide-react";
import { useLaboratorio } from "./hooks/useLaboratorio";
import { ExamsListTab } from "./components/ExamsListTab";
import { ExamCreatorTab } from "./components/ExamCreatorTab";
import { ExamGeneratedConfirm } from "./components/ExamGeneratedConfirm";
import { ExamReviewPage } from "./components/ExamReviewPage";
import { ExamEditPage } from "@/features/laboratory/components/ExamEditPage";
import { VersionResultsPanel } from "@/features/laboratory/components/VersionResultsPanel";
import { RetentionWarningDialog } from "./components/RetentionWarningDialog";
import BanksSection from "./components/BanksSection";
import "@/features/laboratory/components/ExamSidebar.css";
import "./LaboratorioManagement.css";

// Secciones de la vista principal: los exámenes por persona y los bancos por cargo.
const SECTIONS = [{ id: "exams", label: "Exámenes" }, { id: "banks", label: "Por cargo" }];

// Lo que dice el encabezado según la sección de la vista principal.
const SUBTITLES = {
  exams: "Gestiona los carnets de los cargos y usuarios asignados o genera un nuevo examen diagnóstico asistido por IA.",
  banks: "Prepara el examen base de cada cargo de una empresa, revisa su calidad y sigue cómo avanza la generación.",
};

// Debe coincidir con MAX_VERSIONS del backend (services/diagnostic/diagnosticRetention.js).
const MAX_VERSIONS = 3;

const LaboratorioManagement = () => {
  const lab = useLaboratorio();
  const { examDraft, editingFicha } = lab;
  const pageRef = useRef(null);
  const [section, setSection] = useState("exams");
  const insideFicha = ["edit", "version"].includes(lab.activeTab);

  // Cada vista es una página: al cambiar de una a otra se vuelve al inicio.
  useEffect(() => { if (!insideFicha) pageRef.current?.scrollIntoView({ block: "start" }); }, [lab.activeTab, insideFicha]);

  const draftPerson = examDraft ? lab.personFor(examDraft.userId) : null;
  const draftSkills = examDraft ? lab.taxonomyList.filter(item => examDraft.skillIds.includes(item.id)) : [];
  const draftCompetencies = lab.editableQuestions.reduce((list, question) => {
    const name = question.skill_name || "Competencia";
    const existing = list.find(item => item.name === name);
    if (existing) existing.count += 1;
    else list.push({ name, count: 1 });
    return list;
  }, []);
  const retentionTarget = lab.retentionPrompt?.toDelete?.[0];
  const retentionInfo = retentionTarget
    ? lab.existingExams.find(exam => exam.user?.id === examDraft?.userId)?.versions.find(version => version.id === retentionTarget.id)
    : null;

  const onMainView = lab.activeTab === "list";
  const showBanks = onMainView && section === "banks";
  // Editar y ver versiones abren un panel lateral: el encabezado solo tiene acción en la lista y al crear.
  const showHeaderAction = ["list", "creator"].includes(lab.activeTab) && !showBanks;

  return (
    <div className="laboratorio-management-page fade-in" ref={pageRef}>
      {!insideFicha && <SectionHeader
        badge="Diagnósticos"
        title="Laboratorio: examen diagnóstico por cargo"
        subtitle={onMainView ? SUBTITLES[section] : SUBTITLES.exams}
        actions={showHeaderAction ? (
          lab.activeTab === "list" ? (
            <Button variant="primary" size="md" onClick={() => lab.setActiveTab("creator")} iconLeft={<Plus size={18} />}>
              Crear
            </Button>
          ) : (
            <Button variant="outline" size="md" onClick={lab.activeTab === "version" ? lab.handleCloseVersion : lab.leaveToList} iconLeft={<ArrowLeft size={18} />}>
              Volver
            </Button>
          )
        ) : null}
      />}

      {onMainView && <Tabs tabs={SECTIONS} activeTab={section} onChange={setSection} />}

      {showBanks && <BanksSection companies={lab.companiesList} taxonomy={lab.taxonomyList} />}

      {((onMainView && !showBanks) || insideFicha) && (
        <ExamsListTab
          existingExams={lab.existingExams}
          filteredExams={lab.filteredExams}
          searchQuery={lab.listSearchQuery}
          setSearchQuery={lab.setListSearchQuery}
          companyFilter={lab.companyFilter}
          setCompanyFilter={lab.setCompanyFilter}
          onOpenExamForEdit={lab.handleOpenExamForEdit}
          onSwitchToCreator={() => lab.setActiveTab("creator")}
        />
      )}

      {lab.activeTab === "creator" && (
        <ExamCreatorTab
          jobTitle={lab.jobTitle}
          setJobTitle={lab.setJobTitle}
          availableUsers={lab.availableUsers}
          selectedUserId={lab.selectedUserId}
          setSelectedUserId={lab.setSelectedUserId}
          isResolving={lab.isResolving}
          resolvedData={lab.resolvedData}
          selectedSkillIds={lab.selectedSkillIds}
          taxonomyList={lab.taxonomyList}
          selectedLibrarySkillId={lab.selectedLibrarySkillId}
          setSelectedLibrarySkillId={lab.setSelectedLibrarySkillId}
          isGenerating={lab.isGenerating}
          generationError={lab.generationError}
          onResolveSkills={lab.handleResolveSkills}
          onRemoveSkillFromList={lab.handleRemoveSkillFromList}
          onAddSkillFromLibrary={lab.handleAddSkillFromLibrary}
          onGenerateExam={lab.handleGenerateExam}
        />
      )}

      {lab.activeTab === "confirm" && examDraft && (
        <ExamGeneratedConfirm
          person={draftPerson}
          jobTitle={examDraft.jobTitle}
          competencies={draftCompetencies}
          total={lab.editableQuestions.length}
          version={examDraft.version}
          adaptive={examDraft.adaptive}
          context={examDraft.context}
          onChangeSkills={lab.handleChangeSkills}
          onContinue={lab.handleContinueToReview}
        />
      )}

      {lab.activeTab === "review" && examDraft && (
        <ExamReviewPage
          draft={examDraft}
          person={draftPerson}
          skills={draftSkills}
          taxonomyList={lab.taxonomyList}
          questions={lab.editableQuestions}
          questionsEndRef={lab.questionsEndRef}
          isSaving={lab.isSaving}
          regeneratingSkillId={lab.regeneratingSkillId}
          onQuestionChange={lab.handleQuestionChange}
          onOptionChange={lab.handleOptionChange}
          onDeleteQuestion={lab.handleDeleteQuestion}
          onAddQuestion={lab.handleAddQuestion}
          onRegenerateSkill={lab.handleRegenerateSkill}
          onSave={lab.handleSave}
          onBack={lab.handleBackFromReview}
        />
      )}

      <SlideOver isOpen={insideFicha && Boolean(editingFicha)} onClose={lab.leaveToList}
        title={editingFicha?.user?.full_name || "Ficha diagnóstica"} description={editingFicha?.jobTitle} size="xl">
        <div className="exam-sidebar">
          {lab.activeTab === "edit" && editingFicha && (
            <ExamEditPage
              ficha={editingFicha}
              jobTitle={lab.jobTitle}
              resolvedData={lab.resolvedData}
              selectedSkillIds={lab.selectedSkillIds}
              targetContext={lab.targetContext}
              isLoadingTargetContext={lab.isLoadingTargetContext}
              isGenerating={lab.isGenerating}
              generationError={lab.generationError}
              isLoadingDetail={lab.isLoadingDetail}
              onGenerateNextVersion={lab.handleGenerateNextVersion}
              onOpenVersion={lab.handleOpenVersion}
              onDownloadReport={lab.handleDownloadReport}
              onRequestDeleteVersion={lab.setExamToDelete}
            />
          )}
          {lab.activeTab === "version" && lab.versionDetail && (
            <div className="exam-pg fade-in">
              <VersionResultsPanel
                key={lab.versionDetail.exam.id}
                detail={lab.versionDetail}
                onClose={lab.handleCloseVersion}
              />
            </div>
          )}
        </div>
      </SlideOver>

      {lab.retentionPrompt && retentionTarget && (
        <RetentionWarningDialog
          oldest={retentionTarget}
          info={retentionInfo}
          keepCount={MAX_VERSIONS}
          isSaving={lab.isSaving}
          onDownload={lab.handleDownloadReport}
          onConfirm={() => lab.handleSave({ confirmRetention: true })}
          onCancel={() => lab.setRetentionPrompt(null)}
        />
      )}

      <ConfirmActionModal
        isOpen={Boolean(lab.examToDelete)}
        onClose={() => lab.setExamToDelete(null)}
        onConfirm={lab.handleDeleteExamVersion}
        title={`¿Eliminar la versión ${lab.examToDelete?.version ?? ""}?`}
        description={lab.examToDelete ? `Se borrarán las preguntas y el resultado de la versión ${lab.examToDelete.version} de ${editingFicha?.user?.full_name || "esta persona"}. Las demás versiones se conservarán. Esta acción no se puede deshacer.` : ""}
        confirmLabel="Eliminar versión"
        tone="danger"
        isSubmitting={lab.isDeleting}
      />
    </div>
  );
};

export default LaboratorioManagement;
