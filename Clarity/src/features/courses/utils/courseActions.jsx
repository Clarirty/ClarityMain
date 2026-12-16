import React from "react";
import { GitBranch, History, Layers, Undo2, UserCheck, UserMinus } from "lucide-react";
import { EDITABLE_REVIEW_STATES } from "../constants/courseConfig";

/**
 * Qué se puede hacer con un curso (o con una versión) según su estado y quién lo
 * mira. Un solo lugar para esas reglas: lo usan la tarjeta del catálogo y el
 * administrador de versiones, así nunca ofrecen cosas distintas.
 *
 * Cada acción trae `placement`: "button" (botón visible) o "menu" (menú de tres
 * puntos). `handlers` son los de CursosManagement; si falta alguno, esa acción no se ofrece.
 *
 * @param {object} course
 * @param {object} context
 * @param {boolean} context.reviewMode          panel de proveedor (true) o Developer (false)
 * @param {string|null} context.currentReviewerId id con el que el servidor registra al revisor
 * @param {(course: object) => boolean} context.canCreateVersion
 * @param {number} context.versionCount          cuántas versiones tiene el curso
 * @param {object} context.handlers
 * @param {string[]} [context.exclude]           ids de acciones a omitir
 */
export function buildCourseActions(course, { reviewMode, currentReviewerId = null, canCreateVersion = () => false, versionCount = 1, handlers, exclude = [] }) {
  const isArchived = course.status === "archived";
  const pendingReview = !reviewMode && Boolean(course.provider_id) && course.review_status === "in_review";
  const claimedByMe = Boolean(course.review_claimed_by) && course.review_claimed_by === currentReviewerId;
  const claimedByOther = Boolean(course.review_claimed_by) && !claimedByMe;
  // Un curso de proveedor solo se modifica en borrador o rechazado; uno de gestión por empresa, si el
  // servidor dice que esta cuenta puede gestionarlo (`can_manage`: autor, Developer o administrador de su empresa).
  const canModify = reviewMode ? EDITABLE_REVIEW_STATES.includes(course.review_status) : course.can_manage !== false;
  const lockedTitle = claimedByOther ? `Lo está revisando ${course.review_claimed_name}` : undefined;

  const actions = [];
  const add = (id, placement, label, onClick, extra = {}) => {
    if (onClick && !exclude.includes(id)) actions.push({ id, placement, label, onClick: () => onClick(course), ...extra });
  };

  add("preview", "button", "Ver", handlers.onPreview);
  if (pendingReview) {
    add("approve", "button", "Aprobar", handlers.onReview && (() => handlers.onReview(course, "approved")), { disabled: claimedByOther, title: lockedTitle });
    add("reject", "button", "Rechazar", handlers.onReview && (() => handlers.onReview(course, "rejected")), { disabled: claimedByOther, title: lockedTitle, danger: true });
  }
  // Curso de Clarity o de un proveedor en el panel del admin: no lo edita, pero decide cómo llega a su gente.
  if (!reviewMode && !canModify && course.status === "published" && course.access_mode) add("access", "button", "Acceso", handlers.onAccess);
  if (canModify) {
    add("edit", "button", "Gestionar", handlers.onEdit);
    if (reviewMode) add("submit", "button", "Enviar a revisión", handlers.onSubmitReview);
    add("delete", "button", "Eliminar", handlers.onDelete, { danger: true });
  }

  if (pendingReview && !course.review_claimed_by) add("claim", "menu", "Tomar revisión", handlers.onClaim, { icon: <UserCheck size={15} /> });
  if (pendingReview && claimedByMe) add("release", "menu", "Liberar revisión", handlers.onRelease, { icon: <UserMinus size={15} /> });
  if (reviewMode && course.review_status === "in_review") add("withdraw", "menu", "Retirar de revisión", handlers.onWithdraw, { icon: <Undo2 size={15} /> });
  if (reviewMode && course.review_status === "approved" && !isArchived && canCreateVersion(course)) {
    add("new-version", "menu", "Crear versión nueva", handlers.onNewVersion, { icon: <GitBranch size={15} /> });
  }
  if (versionCount > 1) add("versions", "menu", `Versiones (${versionCount})`, handlers.onVersions, { icon: <Layers size={15} /> });
  if (reviewMode || course.provider_id) add("history", "menu", "Ver historial", handlers.onHistory, { icon: <History size={15} /> });

  return actions;
}
