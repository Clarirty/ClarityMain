import React from "react";
import { Eye, Pencil, Send, Settings2, Trash2, X } from "lucide-react";
import { lessonCount } from "@/lib/courseContent";
import { buildCourseActions } from "../../utils/courseActions";

/** Lo que la tarjeta y la lista del catálogo muestran de un curso: una sola regla para las dos vistas. */
const EDIT_FIRST = ["draft", "rejected"];
const MENU_ICONS = { preview: <Eye size={15} />, edit: <Pencil size={15} />, access: <Settings2 size={15} />, delete: <Trash2 size={15} />, reject: <X size={15} />, submit: <Send size={15} /> };

/** 0.7 → "42 min"; 1.58 → "1 h 35 min". */
const formatCourseDuration = (hours) => {
  const total = Math.round((Number(hours) || 0) * 60);
  if (!total) return null;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
};

/** La acción a la vista. En el panel de proveedor depende de dónde va la revisión: corregir, continuar, historial o ver. */
const primaryFor = (course, actions, reviewMode) => {
  if (reviewMode) {
    if (EDIT_FIRST.includes(course.review_status)) {
      const edit = actions.find((item) => item.id === "edit");
      if (edit) return { ...edit, label: course.review_status === "rejected" ? "Corregir" : "Continuar" };
    }
    if (course.review_status === "in_review") {
      const history = actions.find((item) => item.id === "history");
      if (history) return history;
    }
  }
  const order = !reviewMode && course.status === "draft" ? ["approve", "submit", "edit", "preview", "access"] : ["approve", "submit", "access", "preview", "edit"];
  return order.map((id) => actions.find((item) => item.id === id && item.placement === "button")).find(Boolean) || null;
};

export function courseCardModel(course, { family, canCreateVersion, currentReviewerId = null, reviewMode = false, handlers }) {
  const versionCount = family?.versions.length ?? 1;
  const competencies = course.competencies || [];
  const actions = buildCourseActions(course, { reviewMode, currentReviewerId, canCreateVersion, versionCount, handlers });
  const primary = primaryFor(course, actions, reviewMode);
  const menuItems = actions.filter((item) => item.id !== primary?.id).map((item) => ({ ...item, label: item.id === "preview" ? "Vista previa" : item.label, icon: item.icon || MENU_ICONS[item.id] }));
  const isPublished = course.status === "published";

  return {
    versionCount,
    currentVersion: family?.current && family.current.id !== course.id ? family.current : null,
    primary,
    primaryIsMain: Boolean(primary) && ["approve", "submit", "edit"].includes(primary.id),
    menuItems,
    blocks: lessonCount(course),
    duration: formatCourseDuration(course.duration_hours),
    topic: competencies.length
      ? competencies.slice(0, 2).join(" · ") + (competencies.length > 2 ? ` +${competencies.length - 2}` : "")
      : course.category || course.category_id || null,
    // Panel Developer: de quién es el curso (la corporación proveedora, o Clarity si es propio).
    ownerLabel: reviewMode ? null : course.provider_id ? course.provider_name || "Proveedor" : course.company_name || (course.owner_company_id ? "Empresa" : "Clarity"),
    pendingReview: !reviewMode && Boolean(course.provider_id) && course.review_status === "in_review",
    // El admin recibe `access_mode` (lo que eligió su empresa); Developer, el modo del curso de empresa.
    isMandatory: !reviewMode && isPublished && (course.access_mode ? course.access_mode === "mandatory" : course.mandatory === true),
    // Quien aprende no gestiona la publicación: no le mostramos «Público» o «Global».
    showStatus: !(course.can_manage === false && isPublished),
  };
}
