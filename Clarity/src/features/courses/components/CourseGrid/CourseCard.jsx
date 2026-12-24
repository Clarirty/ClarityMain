import React, { useState } from "react";
import { Eye, Image as ImageIcon, Pencil, Settings2, Trash2, X } from "lucide-react";
import { ActionMenu, Badge, Button, Card } from "@/components/ui";
import { lessonCount } from "@/lib/courseContent";
import { COURSE_STATUS, REVIEW_STATUS, REVIEW_STATUS_VARIANT } from "../../constants/courseConfig";
import { buildCourseActions } from "../../utils/courseActions";
import { versionLabel } from "../../utils/courseVersions";
import "./CourseCard.css";

/**
 * Tarjeta de un curso. Con varias versiones, representa al curso entero: muestra
 * la versión más reciente (la que está en movimiento) y avisa cuál es la vigente.
 * Las demás versiones se gestionan desde "Versiones" en el menú de tres puntos.
 *
 * `reviewMode` (panel de proveedor): en vez del estado de publicación muestra el
 * estado de revisión, y solo deja gestionar/eliminar/enviar a revisión mientras
 * el curso está en borrador o rechazado. Qué botones ofrece lo decide
 * `buildCourseActions`, la misma regla que usa el administrador de versiones.
 *
 * @param {{ versions: object[], current: object|null }} [family]
 * @param {node} action       acción extra junto a "Ver" (por ejemplo "Inscribirme" al explorar)
 * @param {object} handlers   onPreview, onEdit, onDelete, onSubmitReview, onReview, onClaim, onRelease, onHistory, onWithdraw, onNewVersion, onVersions
 */
const EDIT_FIRST = ["draft", "rejected"];
const MENU_ICONS = { preview: <Eye size={15} />, edit: <Pencil size={15} />, access: <Settings2 size={15} />, delete: <Trash2 size={15} />, reject: <X size={15} /> };

/** 0.7 → "42 min"; 1.58 → "1 h 35 min". */
const formatCourseDuration = (hours) => {
  const total = Math.round((Number(hours) || 0) * 60);
  if (!total) return null;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
};

export const CourseCard = ({ course, family, canCreateVersion, currentReviewerId = null, reviewMode = false, action, ...handlers }) => {
  const [failedImage, setFailedImage] = useState(null);
  const claimedByMe = Boolean(course.review_claimed_by) && course.review_claimed_by === currentReviewerId;
  const versionCount = family?.versions.length ?? 1;
  const currentVersion = family?.current && family.current.id !== course.id ? family.current : null;

  const archivedLabel = COURSE_STATUS.find((status) => status.value === course.status)?.label || course.status;
  const statusLabel = reviewMode
    ? REVIEW_STATUS.find((status) => status.value === course.review_status)?.label || course.review_status
    : course.status === "draft" ? "Borrador · Solo tú" : course.status === "archived" ? archivedLabel : course.visibility === "global" ? "Global" : "Público";

  const isPublished = course.status === "published";
  const isArchived = course.status === "archived";
  const pendingReview = !reviewMode && Boolean(course.provider_id) && course.review_status === "in_review";
  const competencyCount = (course.competencies || []).length;
  const contentBlockCount = lessonCount(course);
  const categoryLabel = course.category || course.category_id || null;
  // Panel Developer: de quién es el curso (la corporación proveedora, o Clarity si es propio).
  const ownerLabel = reviewMode ? null : course.provider_id ? course.provider_name || "Proveedor" : course.company_name || (course.owner_company_id ? "Empresa" : "Clarity");

  // Gestión: si el curso es obligatorio para la empresa. El admin recibe `access_mode` (lo que eligió su empresa);
  // Developer, el modo del curso de empresa. La vista de quien aprende no trae ninguno de los dos.
  const isMandatory = !reviewMode && isPublished && (course.access_mode ? course.access_mode === "mandatory" : course.mandatory === true);

  const actions = buildCourseActions(course, { reviewMode, currentReviewerId, canCreateVersion, versionCount, handlers });
  // Una sola acción visible (la más usada en ese estado); el resto va al menú de tres puntos.
  const editFirst = reviewMode ? EDIT_FIRST.includes(course.review_status) : course.status === "draft";
  const primaryOrder = editFirst ? ["approve", "submit", "edit", "preview", "access"] : ["approve", "submit", "access", "preview", "edit"];
  const primary = primaryOrder.map((id) => actions.find((item) => item.id === id && item.placement === "button")).find(Boolean) || null;
  const menuItems = actions.filter((item) => item !== primary).map((item) => ({ ...item, icon: item.icon || MENU_ICONS[item.id] }));
  const primaryIsMain = Boolean(primary) && ["approve", "submit", "edit"].includes(primary.id);
  const duration = formatCourseDuration(course.duration_hours);
  const topic = competencyCount > 0
    ? course.competencies.slice(0, 2).join(" · ") + (competencyCount > 2 ? ` +${competencyCount - 2}` : "")
    : categoryLabel;

  return (
    <Card className="catalog-course-card" padding="none">
      <div className="catalog-course-card__thumbnail">
        {course.thumbnail_url && failedImage !== course.thumbnail_url ? (
          <img
            src={course.thumbnail_url}
            alt={course.title}
            className="catalog-course-card__img"
            loading="lazy"
            onError={() => setFailedImage(course.thumbnail_url)}
          />
        ) : (
          <div className="catalog-course-card__placeholder">
            <ImageIcon size={22} aria-hidden="true" className="catalog-course-card__placeholder-icon" />
          </div>
        )}
      </div>

      <div className="catalog-course-card__body">
        <div className="catalog-course-card__top">
          <div className="catalog-course-card__badges">
            {/* Quien aprende no gestiona la publicación: no le mostramos «Público» o «Global». */}
            {!(course.can_manage === false && isPublished) && (
              <Badge variant={reviewMode ? REVIEW_STATUS_VARIANT[course.review_status] : isPublished ? (course.visibility === "global" ? "info" : "success") : isArchived ? "neutral" : "warning"}>
                {statusLabel}
              </Badge>
            )}
            {pendingReview && <Badge variant="info">Por revisar</Badge>}
            {isMandatory && <Badge variant="neutral">Obligatorio</Badge>}
            {versionCount > 1 && <Badge variant="neutral">{versionLabel(course)}</Badge>}
            {reviewMode && isArchived && <Badge variant="neutral">Reemplazado</Badge>}
          </div>
          {menuItems.length > 0 && <ActionMenu items={menuItems} ariaLabel={`Más acciones de ${course.title}`} />}
        </div>

        <h3 className="catalog-course-card__title">{course.title}</h3>
        {course.opportunity?.is_reinforcement && <Badge variant="warning">Refuerzo de tu plan</Badge>}
        {course.opportunity?.enrollment_origin === "company" && <Badge variant="primary">Asignado por tu empresa</Badge>}
        {course.opportunity?.matches_personal_goal && <Badge variant="info">Relacionado con tus objetivos</Badge>}

        <div className="catalog-course-card__facts">
          {topic && <span>{topic}</span>}
          <span>
            {contentBlockCount} {contentBlockCount === 1 ? "bloque" : "bloques"}
            {duration ? ` · ${duration}` : ""}
          </span>
          {ownerLabel && <span title="Producido por">{ownerLabel}</span>}
        </div>

        {course.can_manage !== false && course.status === "published" && course.visibility === "public" && !course.audience_company_ids?.length && (
          <p className="catalog-course-card__note">Audiencia pendiente de configurar</p>
        )}
        {currentVersion && (
          <p className="catalog-course-card__note">Versión vigente: {versionLabel(currentVersion)} (publicada). Esta es la versión nueva.</p>
        )}
        {course.review_status === "in_review" && course.review_claimed_name && (
          <p className="catalog-course-card__note">
            {reviewMode ? "Clarity lo está revisando" : `En revisión por ${claimedByMe ? "ti" : course.review_claimed_name}`}
          </p>
        )}
        {course.review_status === "rejected" && course.review_notes && (
          <p className="catalog-course-card__note catalog-course-card__note--danger">Motivo del rechazo: {course.review_notes}</p>
        )}

        <div className="catalog-course-card__actions">
          {primary && (
            <Button
              variant={primaryIsMain ? "primary" : "outline"}
              size="sm"
              disabled={primary.disabled}
              title={primary.title}
              iconLeft={primary.id === "preview" ? <Eye size={15} /> : undefined}
              onClick={primary.onClick}
            >
              {primary.id === "preview" ? "Vista previa" : primary.label}
            </Button>
          )}
          {action}
        </div>
      </div>
    </Card>
  );
};
