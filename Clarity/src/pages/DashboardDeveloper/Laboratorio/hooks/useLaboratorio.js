import { useMemo, useRef, useState } from "react";
import { useToast } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";
import * as api from "../services/laboratoryApi";
import { MAX_SKILLS, useExamDraft } from "./useExamDraft";
import { useLabCatalog } from "./useLabCatalog";

/**
 * Laboratorio de exámenes. Vistas: list | creator | confirm | review | edit | version.
 * Aquí viven el cargo y las competencias del examen nuevo y la ficha que se está editando;
 * los datos están en useLabCatalog y el examen en revisión en useExamDraft.
 */
export const useLaboratorio = () => {
  const toast = useToast();
  const { run, isBusy } = useInFlight();
  const catalog = useLabCatalog();
  const { existingExams, taxonomyList, availableUsers, skillObjects } = catalog;

  const [activeTab, setActiveTab] = useState("list");
  const [jobTitle, setJobTitle] = useState("");
  const [resolvedData, setResolvedData] = useState(null);
  const [selectedSkillIds, setSelectedSkillIds] = useState([]);
  const [selectedLibrarySkillId, setSelectedLibrarySkillId] = useState("");
  const [editingUserId, setEditingUserId] = useState(null);
  const [targetContext, setTargetContext] = useState(null);
  const [isLoadingTargetContext, setIsLoadingTargetContext] = useState(false);
  const targetContextRequest = useRef(0);
  const [versionDetail, setVersionDetail] = useState(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const versionDetailRequest = useRef(0);
  const [examToDelete, setExamToDelete] = useState(null);

  const editingFicha = useMemo(() => existingExams.find(exam => exam.user?.id === editingUserId) || null, [existingExams, editingUserId]);

  const effectiveResolvedData = useMemo(() => {
    if (!editingUserId || !resolvedData) return resolvedData;
    const syncedSkills = skillObjects(selectedSkillIds);
    return syncedSkills.length > 0 ? { ...resolvedData, skills: syncedSkills } : resolvedData;
  }, [editingUserId, resolvedData, selectedSkillIds, skillObjects]);

  // La persona seleccionada siempre debe estar entre las disponibles (o ser la que se edita).
  const effectiveSelectedUserId = editingUserId
    ? catalog.selectedUserId
    : availableUsers.some(user => user.id === catalog.selectedUserId) ? catalog.selectedUserId : (availableUsers[0]?.id || "");

  const draft = useExamDraft({
    taxonomyList, skillObjects, fetchExistingExams: catalog.fetchExistingExams, setActiveTab,
    onSaved: ({ userId, backToEdit }) => {
      if (backToEdit) {
        setEditingUserId(userId);
        setVersionDetail(null);
        setActiveTab("edit");
      } else {
        resetCreatorState();
        setActiveTab("list");
      }
    },
  });

  function resetCreatorState() {
    setJobTitle("");
    setResolvedData(null);
    setSelectedSkillIds([]);
    setSelectedLibrarySkillId("");
    draft.setGenerationError(null);
  }

  // ── Cargo y competencias ───────────────────────────────────────────────────
  const handleResolveSkills = (event) => {
    if (event) event.preventDefault();
    if (!jobTitle.trim()) {
      toast.error("Por favor escribe un cargo laboral.");
      return undefined;
    }
    return run(async () => {
      setResolvedData(null);
      draft.setGenerationError(null);
      try {
        const data = await api.resolveSkills(jobTitle.trim());
        setResolvedData(data);
        setSelectedSkillIds((data.skills || []).map(skill => skill.id));
        if (data.isCached) toast.success("Habilidades cargadas desde Caché BD.");
        else toast.info("Habilidades sugeridas con Gemini IA.");
      } catch (err) {
        toast.error(err.message);
      }
    }, "resolve");
  };

  const handleAddSkillFromLibrary = () => {
    if (!selectedLibrarySkillId) return;
    const skillToAdd = taxonomyList.find(skill => skill.id === selectedLibrarySkillId);
    if (!skillToAdd) return;
    if ((resolvedData?.skills?.length || 0) >= MAX_SKILLS) {
      toast.error(`Máximo ${MAX_SKILLS} habilidades permitidas.`);
      return;
    }
    if (!resolvedData.skills.some(skill => skill.id === skillToAdd.id)) {
      setResolvedData(previous => ({ ...previous, skills: [...previous.skills, skillToAdd] }));
    }
    if (!selectedSkillIds.includes(skillToAdd.id)) setSelectedSkillIds(previous => [...previous, skillToAdd.id]);
    toast.success(`Habilidad "${skillToAdd.skill}" agregada.`);
    setSelectedLibrarySkillId("");
  };

  const handleRemoveSkillFromList = skillId => {
    setResolvedData(previous => ({ ...previous, skills: (previous.skills || []).filter(skill => skill.id !== skillId) }));
    setSelectedSkillIds(previous => previous.filter(id => id !== skillId));
    toast.info("Habilidad removida.");
  };

  // ── Generación y revisión ──────────────────────────────────────────────────
  const handleGenerateExam = () => draft.generate({ userId: effectiveSelectedUserId, title: jobTitle.trim(), skillIds: selectedSkillIds, tabAfterCancel: "creator" });
  const handleGenerateNextVersion = () => draft.generate({ userId: editingUserId, title: jobTitle.trim(), skillIds: selectedSkillIds, tabAfterCancel: "edit" });
  const handleContinueToReview = () => setActiveTab("review");
  const handleChangeSkills = () => setActiveTab(draft.returnTab);
  const handleBackFromReview = () => setActiveTab(draft.examDraft?.examId ? "edit" : "confirm");

  // ── Ficha de una persona: ver contexto, versiones y resultados ───────────
  const loadTargetContext = (userId, previousCargo = '') => {
    if (!userId || typeof api.getTargetContext !== "function") {
      setTargetContext(null);
      setIsLoadingTargetContext(false);
      return;
    }
    const requestId = ++targetContextRequest.current;
    setTargetContext(null);
    setIsLoadingTargetContext(true);
    Promise.resolve(api.getTargetContext(userId))
      .then(async (data) => {
        if (requestId !== targetContextRequest.current) return;
        setTargetContext(data || null);
        const currentCargo = data?.worker?.cargo?.trim();
        if (!currentCargo || !previousCargo || currentCargo.toLocaleLowerCase('es') === previousCargo.toLocaleLowerCase('es')) return;
        setJobTitle(currentCargo);
        setSelectedSkillIds([]);
        setResolvedData(null);
        try {
          const resolved = await api.resolveSkills(currentCargo);
          if (requestId !== targetContextRequest.current) return;
          setResolvedData(resolved);
          setSelectedSkillIds((resolved.skills || []).map(skill => skill.id));
        } catch (cause) {
          if (requestId === targetContextRequest.current) toast.error(cause.message || 'No pudimos cargar las habilidades del cargo nuevo.');
        }
      })
      .catch(() => {
        if (requestId === targetContextRequest.current) setTargetContext(null);
      })
      .finally(() => {
        if (requestId === targetContextRequest.current) setIsLoadingTargetContext(false);
      });
  };

  const handleOpenExamForEdit = ficha => {
    setEditingUserId(ficha.user.id);
    catalog.setSelectedUserId(ficha.user.id);
    setJobTitle(ficha.jobTitle);
    setSelectedSkillIds(ficha.skillIds);
    setResolvedData({ source: "manual", isCached: true, jobTitle: ficha.jobTitle, skills: skillObjects(ficha.skillIds) });
    setVersionDetail(null);
    draft.setGenerationError(null);
    loadTargetContext(ficha.user.id, ficha.jobTitle?.trim());
    setActiveTab("edit");
  };

  const handleEditCurrentVersion = () => {
    if (editingFicha) draft.startEditingCurrent(editingFicha);
  };

  const handleOpenVersion = version => run(async () => {
    const requestId = ++versionDetailRequest.current;
    setIsLoadingDetail(true);
    try {
      const detail = await api.getExamDetail(version.id);
      if (requestId === versionDetailRequest.current) {
        setVersionDetail(detail);
        setActiveTab("version");
      }
    } catch (err) {
      if (requestId === versionDetailRequest.current) toast.error(err.message);
    } finally {
      if (requestId === versionDetailRequest.current) setIsLoadingDetail(false);
    }
  }, "open-version");

  const handleCloseVersion = () => {
    setVersionDetail(null);
    setActiveTab("edit");
  };

  const handleDownloadReport = async examId => {
    try {
      api.downloadPdf(await api.getExamReport(examId));
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    }
  };

  const handleDeleteExamVersion = () => run(async () => {
    if (!examToDelete) return;
    try {
      await api.deleteExamVersion(examToDelete.id);
      toast.success(`Versión ${examToDelete.version} eliminada.`);
      setExamToDelete(null);
      const refreshed = await catalog.fetchExistingExams();
      const nextFicha = refreshed.find(exam => exam.user?.id === editingUserId);
      if (nextFicha) {
        setJobTitle(nextFicha.jobTitle);
        setSelectedSkillIds(nextFicha.skillIds);
        setResolvedData({ source: "manual", isCached: true, jobTitle: nextFicha.jobTitle, skills: skillObjects(nextFicha.skillIds) });
        loadTargetContext(editingUserId, nextFicha.jobTitle?.trim());
      } else {
        setEditingUserId(null);
        resetCreatorState();
        setActiveTab("list");
      }
    } catch (err) {
      toast.error(err.message);
    }
  }, "delete");

  const leaveToList = () => {
    targetContextRequest.current += 1;
    versionDetailRequest.current += 1;
    resetCreatorState();
    setEditingUserId(null);
    setTargetContext(null);
    setIsLoadingTargetContext(false);
    setVersionDetail(null);
    setIsLoadingDetail(false);
    draft.clearDraft();
    setActiveTab("list");
  };

  return {
    jobTitle, setJobTitle, isResolving: isBusy("resolve"), resolvedData: effectiveResolvedData, selectedSkillIds,
    usersList: catalog.usersList, availableUsers, companiesList: catalog.companiesList,
    selectedUserId: effectiveSelectedUserId, setSelectedUserId: catalog.setSelectedUserId,
    taxonomyList, selectedLibrarySkillId, setSelectedLibrarySkillId,
    activeTab, setActiveTab,
    existingExams, filteredExams: catalog.filteredExams, isLoadingExams: catalog.isLoadingExams, examsError: catalog.examsError, retryExams: catalog.fetchExistingExams,
    listSearchQuery: catalog.listSearchQuery, setListSearchQuery: catalog.setListSearchQuery,
    companyFilter: catalog.companyFilter, setCompanyFilter: catalog.setCompanyFilter,
    examDraft: draft.examDraft, editableQuestions: draft.editableQuestions, questionsEndRef: draft.questionsEndRef,
    isGenerating: draft.isGenerating, generationError: draft.generationError,
    regeneratingSkillId: draft.regeneratingSkillId, isSaving: draft.isSaving,
    retentionPrompt: draft.retentionPrompt, setRetentionPrompt: draft.setRetentionPrompt,
    editingFicha, targetContext, isLoadingTargetContext, versionDetail, isLoadingDetail,
    examToDelete, setExamToDelete, isDeleting: isBusy("delete"),
    personFor: catalog.personFor,
    handleResolveSkills, handleAddSkillFromLibrary, handleRemoveSkillFromList,
    handleGenerateExam, handleGenerateNextVersion,
    handleContinueToReview, handleChangeSkills, handleBackFromReview,
    handleRegenerateSkill: draft.handleRegenerateSkill,
    handleQuestionChange: draft.handleQuestionChange, handleOptionChange: draft.handleOptionChange,
    handleAddQuestion: draft.handleAddQuestion, handleDeleteQuestion: draft.handleDeleteQuestion,
    handleSave: draft.handleSave,
    handleOpenExamForEdit, handleEditCurrentVersion, handleOpenVersion, handleCloseVersion, handleDownloadReport,
    handleDeleteExamVersion, leaveToList,
  };
};
