import { useRef, useState } from "react";
import { useToast } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";

/**
 * Acciones sobre los cursos del catálogo: guardar, borrar, enviar a revisión, decidir una
 * revisión, tomar/liberar, retirar y crear una versión nueva. Guarda qué diálogo está abierto
 * y para qué curso; el catálogo (`loadCourses`) y la navegación entre vistas vienen de fuera.
 */
export function useCourseActions({
  api,
  reviewMode,
  loadCourses,
  familyByCourseId,
  setCurrentView,
  setSelectedCourse,
  openPreview,
  openEditWizard,
}) {
  const toast = useToast();
  // Una acción de cada tipo a la vez: un doble clic en confirmar no la ejecuta dos veces (el candado es síncrono).
  const { run, isBusy } = useInFlight();
  const isDeleting = isBusy("delete");
  const isSubmitting = isBusy("submit");
  const isWorking = isBusy("work");
  const isReviewing = isBusy("review");
  const { createCourse, updateCourse, deleteCourse } = api;

  // Estado de eliminación (modal sobre el catálogo). Antes de confirmar se pregunta cuántas personas
  // tienen el curso, porque su avance se borra con él: { loading } | { data } | { error } | null.
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [courseToDelete, setCourseToDelete] = useState(null);
  const [deleteImpact, setDeleteImpact] = useState(null);
  const impactRequest = useRef(0);

  // Envío a revisión (solo proveedor)
  const [courseToSubmit, setCourseToSubmit] = useState(null);

  // Historial, retiro y versión nueva (flujo de revisión)
  const [historyCourse, setHistoryCourse] = useState(null);
  const [versionsFamilyKey, setVersionsFamilyKey] = useState(null); // curso cuyo administrador de versiones está abierto
  const [courseToWithdraw, setCourseToWithdraw] = useState(null);
  const [courseToVersion, setCourseToVersion] = useState(null);

  // Aprobar/rechazar un curso de proveedor (solo Developer): { course, decision }
  const [reviewTarget, setReviewTarget] = useState(null);

  /* ── Guardar curso (crear o editar) ── */
  const handleSaveCourse = async (formData, id) => {
    try {
      const saved = id ? await updateCourse(id, formData) : await createCourse(formData);
      const base = id ? "Curso actualizado correctamente." : reviewMode ? "Curso creado como borrador." : formData.status === "draft" ? "Borrador guardado en tu cuenta." : "Curso creado y añadido al catálogo.";
      const assigned = Number(saved?.assigned_now) || 0;
      toast.success(assigned ? `${base} Se asignó como obligatorio a ${assigned} ${assigned === 1 ? "persona" : "personas"}.` : base);
      await loadCourses();
      setCurrentView("catalog");
    } catch (err) {
      console.error("Error guardando el curso:", err);
      toast.error(err.message || "Error al guardar el curso en la base de datos.");
      throw err;
    }
  };

  /* ── Guardar y enviar a revisión desde el asistente (proveedor) ── */
  const handleSaveAndSubmit = async (formData, id) => {
    let saved;
    try {
      saved = id ? await updateCourse(id, formData) : await createCourse(formData);
    } catch (err) {
      toast.error(err.message || "Error al guardar el curso en la base de datos.");
      throw err;
    }
    // Ya está guardado: si el envío falla, el borrador queda en el catálogo y se reintenta desde allí.
    try {
      await api.submitCourseForReview(id ?? saved.id);
      toast.success("Curso enviado a revisión. Clarity lo revisará pronto.");
    } catch (err) {
      toast.error(`Guardamos el borrador, pero no se pudo enviar: ${err.message}`);
    }
    await loadCourses();
    setCurrentView("catalog");
  };

  /* ── Confirmar eliminación ── */
  const handleDeleteConfirm = () => {
    if (!courseToDelete) return undefined;
    return run(async () => {
      try {
        const result = await deleteCourse(courseToDelete.id);
        const removed = Number(result?.removedEnrollments) || 0;
        toast.success(removed ? `Curso eliminado junto con el avance de ${removed} ${removed === 1 ? "persona" : "personas"}.` : "Curso eliminado del catálogo.");
        setDeleteOpen(false);
        setCourseToDelete(null);
        await loadCourses();
      } catch (err) {
        // El diálogo sigue abierto para reintentar: no se suelta el curso, o quedaría en blanco.
        toast.error(err.message || "No se pudo eliminar el curso. Intenta de nuevo.");
      }
    }, "delete");
  };

  /* ── Archivar en lugar de borrar: deja de estar disponible y se conserva lo que la gente ya hizo ── */
  const handleArchiveInstead = () => {
    if (!courseToDelete || !api.setCourseStatus) return undefined;
    return run(async () => {
      try {
        await api.setCourseStatus(courseToDelete.id, "archived");
        toast.success("Curso archivado: ya no está disponible y se conserva el avance de quienes lo tenían.");
        setDeleteOpen(false);
        setCourseToDelete(null);
        await loadCourses();
      } catch (err) {
        toast.error(err.message || "No se pudo archivar el curso. Intenta de nuevo.");
      }
    }, "delete");
  };

  /* ── Confirmar envío a revisión (proveedor) ── */
  const handleSubmitConfirm = () => run(async () => {
    try {
      await api.submitCourseForReview(courseToSubmit.id);
      toast.success("Curso enviado a revisión. Clarity lo revisará pronto.");
      setCourseToSubmit(null);
      await loadCourses();
    } catch (err) {
      toast.error(err.message || "No se pudo enviar el curso a revisión.");
    }
  }, "submit");

  /* ── Aprobar / rechazar un curso de proveedor (Developer) ── */
  const handleReviewConfirm = (notes) => run(async () => {
    try {
      await api.reviewCourse(reviewTarget.course.id, reviewTarget.decision, notes);
      toast.success(reviewTarget.decision === "approved" ? "Curso aprobado y publicado." : "Curso rechazado. El proveedor verá el motivo.");
      setReviewTarget(null);
      await loadCourses();
    } catch (err) {
      toast.error(err.message || "No se pudo revisar el curso.");
    }
  }, "review");

  /* ── Flujo de revisión: tomar/liberar (Developer), retirar y versión nueva (proveedor) ── */
  const runAction = (action, successMessage, errorMessage) => run(async () => {
    try {
      await action();
      toast.success(successMessage);
      await loadCourses();
    } catch (err) {
      toast.error(err.message || errorMessage);
      await loadCourses(); // el estado pudo cambiar mientras tanto (p. ej. otro revisor lo tomó)
    }
  }, "work");

  const handleClaim = (course) => runAction(() => api.claimReview(course.id), "Tomaste la revisión de este curso.", "No se pudo tomar la revisión.");
  const handleRelease = (course) => runAction(() => api.releaseReview(course.id), "Liberaste la revisión.", "No se pudo liberar la revisión.");

  const handleWithdrawConfirm = async () => {
    await runAction(() => api.withdrawFromReview(courseToWithdraw.id), "Retiraste el curso de revisión: vuelve a ser un borrador.", "No se pudo retirar el curso.");
    setCourseToWithdraw(null);
  };

  // Crea la versión nueva y abre de inmediato el asistente de edición con esa copia:
  // para eso se pidió, no tiene sentido hacerle buscarla en el catálogo.
  const handleVersionConfirm = () => run(async () => {
    try {
      const created = await api.createNewVersion(courseToVersion.id);
      setCourseToVersion(null);
      toast.success(`Creamos la versión ${created.version}. La actual sigue publicada hasta que se apruebe esta.`);
      await loadCourses();
      setSelectedCourse(created);
      setCurrentView("wizard");
    } catch (err) {
      setCourseToVersion(null);
      toast.error(err.message || "No se pudo crear la versión nueva.");
      await loadCourses(); // el estado pudo cambiar mientras tanto (p. ej. ya había otra versión en preparación)
    }
  }, "work");

  const requestDelete = (course) => {
    setCourseToDelete(course);
    setDeleteOpen(true);
    const request = ++impactRequest.current;
    if (!api.getDeletionImpact) {
      setDeleteImpact(null);
      return;
    }
    setDeleteImpact({ loading: true });
    // Si se abre otro curso antes de que llegue la respuesta, esta se descarta.
    api.getDeletionImpact(course.id).then(
      (data) => { if (impactRequest.current === request) setDeleteImpact({ data }); },
      (err) => { if (impactRequest.current === request) setDeleteImpact({ error: err.message || "No pudimos revisar quién tiene este curso." }); },
    );
  };

  // Acciones disponibles sobre un curso o una versión. Las usan las tarjetas y el
  // administrador de versiones; qué se ofrece en cada caso lo decide buildCourseActions.
  const courseHandlers = {
    onPreview: openPreview,
    onEdit: openEditWizard,
    onDelete: requestDelete,
    onSubmitReview: setCourseToSubmit,
    onReview: (course, decision) => setReviewTarget({ course, decision }),
    onClaim: handleClaim,
    onRelease: handleRelease,
    onHistory: setHistoryCourse,
    onWithdraw: setCourseToWithdraw,
    onNewVersion: setCourseToVersion,
    onVersions: (course) => setVersionsFamilyKey(familyByCourseId.get(course.id)?.key ?? null),
  };

  return {
    handleSaveCourse,
    handleSaveAndSubmit,
    courseHandlers,
    versionsFamilyKey,
    dialogs: {
      deleteOpen, courseToDelete, isDeleting, deleteImpact,
      onCloseDelete: () => setDeleteOpen(false),
      onConfirmDelete: handleDeleteConfirm,
      onArchiveInstead: api.setCourseStatus ? handleArchiveInstead : undefined,
      reviewTarget, isReviewing,
      onCloseReview: () => setReviewTarget(null),
      onConfirmReview: handleReviewConfirm,
      onCloseVersions: () => setVersionsFamilyKey(null),
      historyCourse,
      onCloseHistory: () => setHistoryCourse(null),
      courseToWithdraw, isWorking,
      onCloseWithdraw: () => setCourseToWithdraw(null),
      onConfirmWithdraw: handleWithdrawConfirm,
      courseToVersion,
      onCloseVersion: () => setCourseToVersion(null),
      onConfirmVersion: handleVersionConfirm,
      courseToSubmit, isSubmitting,
      onCloseSubmit: () => setCourseToSubmit(null),
      onConfirmSubmit: handleSubmitConfirm,
    },
  };
}
