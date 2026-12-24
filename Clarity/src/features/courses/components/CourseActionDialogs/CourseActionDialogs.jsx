import React from "react";
import { ConfirmActionModal } from "@/components/feedback";
import CourseDeleteDialog from "../CourseDeleteDialog/CourseDeleteDialog";
import CourseReviewDialog from "../CourseReviewDialog/CourseReviewDialog";
import CourseReviewHistoryDialog from "../CourseReviewHistoryDialog/CourseReviewHistoryDialog";
import CourseVersionsDialog from "../CourseVersionsDialog/CourseVersionsDialog";

/**
 * Diálogos del catálogo de cursos. Cada uno se muestra solo cuando hay un curso para el que
 * abrirlo (`dialogs`, de useCourseActions); el administrador de versiones además necesita la
 * familia del curso y las acciones disponibles.
 */
const CourseActionDialogs = ({ dialogs, reviewMode, versionsFamily, canCreateVersion, currentReviewerId, courseHandlers, loadReviewEvents }) => {
  const {
    deleteOpen, courseToDelete, isDeleting, deleteImpact, onCloseDelete, onConfirmDelete, onArchiveInstead,
    reviewTarget, isReviewing, onCloseReview, onConfirmReview,
    onCloseVersions,
    historyCourse, onCloseHistory,
    courseToWithdraw, isWorking, onCloseWithdraw, onConfirmWithdraw,
    courseToVersion, onCloseVersion, onConfirmVersion,
    courseToSubmit, isSubmitting, onCloseSubmit, onConfirmSubmit,
  } = dialogs;

  return (
    <>
      {/* Confirmación de eliminación: dice cuántas personas lo tienen y ofrece archivarlo */}
      <CourseDeleteDialog
        isOpen={deleteOpen}
        course={courseToDelete}
        impact={deleteImpact}
        isDeleting={isDeleting}
        onClose={onCloseDelete}
        onConfirm={onConfirmDelete}
        onArchiveInstead={onArchiveInstead}
      />

      {/* Aprobar o rechazar un curso de proveedor (Developer) */}
      {reviewTarget && (
        <CourseReviewDialog
          course={reviewTarget.course}
          decision={reviewTarget.decision}
          onClose={onCloseReview}
          onConfirm={onConfirmReview}
          isSubmitting={isReviewing}
        />
      )}

      {/* Administrador de versiones de un curso */}
      {versionsFamily && (
        <CourseVersionsDialog
          family={versionsFamily}
          reviewMode={reviewMode}
          canCreateVersion={canCreateVersion}
          currentReviewerId={currentReviewerId}
          handlers={courseHandlers}
          onClose={onCloseVersions}
        />
      )}

      {/* Historial de revisión de un curso */}
      {historyCourse && <CourseReviewHistoryDialog course={historyCourse} loadEvents={loadReviewEvents} onClose={onCloseHistory} />}

      {/* Retirar de revisión (proveedor) */}
      {courseToWithdraw && (
        <ConfirmActionModal
          isOpen
          onClose={onCloseWithdraw}
          onConfirm={onConfirmWithdraw}
          isSubmitting={isWorking}
          title="Retirar de revisión"
          level={1}
          consequences={[`«${courseToWithdraw.title}» volverá a ser un borrador y podrás editarlo.`, "Clarity deja de revisarlo. Cuando lo tengas listo, vuelve a enviarlo."]}
          confirmLabel="Retirar"
        />
      )}

      {/* Crear versión nueva de un curso aprobado (proveedor) */}
      {courseToVersion && (
        <ConfirmActionModal
          isOpen
          onClose={onCloseVersion}
          onConfirm={onConfirmVersion}
          isSubmitting={isWorking}
          title="Crear versión nueva"
          level={1}
          consequences={[`Crearemos una copia de «${courseToVersion.title}» como borrador para que la corrijas.`, "La versión actual sigue publicada hasta que Clarity apruebe la nueva; entonces se archiva."]}
          confirmLabel="Crear versión nueva"
        />
      )}

      {/* Confirmación de envío a revisión (proveedor) */}
      {courseToSubmit && (
        <ConfirmActionModal
          isOpen
          onClose={onCloseSubmit}
          onConfirm={onConfirmSubmit}
          isSubmitting={isSubmitting}
          title="Enviar a revisión"
          level={1}
          consequences={[`«${courseToSubmit.title}» quedará bloqueado mientras Clarity lo revisa.`, "No podrás editarlo ni eliminarlo hasta que lo aprueben o lo rechacen."]}
          confirmLabel="Enviar a revisión"
          tone="default"
        />
      )}
    </>
  );
};

export default CourseActionDialogs;
