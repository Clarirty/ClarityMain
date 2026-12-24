import React, { useState } from "react";
import { BookOpen, Building2, Clock } from "lucide-react";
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
  const buttons = actions.filter((action) => action.placement === "button");
  const menuItems = actions.filter((action) => action.placement === "menu");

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
            <span className="catalog-course-card__placeholder-letter">
              {course.title?.[0]?.toUpperCase() || "C"}
            </span>
          </div>
        )}

        <div className="catalog-course-card__badges">
          {/* Quien aprende no gestiona la publicación: no le mostramos «Público» o «Global». */}
          {!(course.can_manage === false && isPublished) && <Badge variant={reviewMode ? REVIEW_STATUS_VARIANT[course.review_status] : isPublished ? "success" : isArchived ? "neutral" : "warning"}>
            {statusLabel}
          </Badge>}
          {!reviewMode && course.provider_id && (
            <Badge variant={pendingReview ? "info" : "neutral"}>{pendingReview ? "Por revisar" : "Proveedor"}</Badge>
          )}
          {isMandatory && <Badge variant="info">Obligatorio</Badge>}
          {versionCount > 1 && <Badge variant="neutral">{versionLabel(course)}</Badge>}
          {reviewMode && isArchived && <Badge variant="neutral">Reemplazado</Badge>}
        </div>
      </div>

      <div className="catalog-course-card__body">
        {(categoryLabel || ownerLabel) && (
          <div className="catalog-course-card__meta">
            {categoryLabel && <span className="catalog-course-card__category">{categoryLabel}</span>}
            {ownerLabel && (
              <span className="catalog-course-card__provider" title="Producido por">
                <Building2 size={12} /> Producido por {ownerLabel}
              </span>
            )}
          </div>
        )}

        <h3 className="catalog-course-card__title">{course.title}</h3>
        {course.opportunity?.is_reinforcement && <Badge variant="warning">Refuerzo de tu plan</Badge>}
        {course.opportunity?.enrollment_origin === 'company' && <Badge variant="primary">Asignado por tu empresa</Badge>}
        {course.opportunity?.matches_personal_goal && <Badge variant="info">Relacionado con tus objetivos</Badge>}
        {course.can_manage !== false && course.status === "published" && course.visibility === "public" && !course.audience_company_ids?.length && (
          <p className="catalog-course-card__audience-note">Audiencia pendiente de configurar</p>
        )}
        <p className="catalog-course-card__description">{course.description}</p>

        {currentVersion && (
          <p className="catalog-course-card__description">
            Versión vigente: {versionLabel(currentVersion)} (publicada). Esta es la versión nueva.
          </p>
        )}

        {course.review_status === "in_review" && course.review_claimed_name && (
          <p className="catalog-course-card__description">
            {reviewMode ? "Clarity lo está revisando" : `En revisión por ${claimedByMe ? "ti" : course.review_claimed_name}`}
          </p>
        )}

        {reviewMode && course.review_status === "rejected" && course.review_notes && (
          <p className="catalog-course-card__description catalog-course-card__description--danger">
            Motivo del rechazo: {course.review_notes}
          </p>
        )}

        {competencyCount > 0 && (
          <div className="catalog-course-card__competencies">
            {(course.competencies || []).slice(0, 3).map((competency) => (
              <span key={competency} className="catalog-course-card__comp-chip">
                {competency}
              </span>
            ))}
            {competencyCount > 3 && (
              <span className="catalog-course-card__comp-more">
                +{competencyCount - 3}
              </span>
            )}
          </div>
        )}

        <div className="catalog-course-card__metrics">
          <div className="catalog-course-card__metric">
            <Clock size={13} />
            <span>{course.duration_hours || 0}h</span>
          </div>
          <div className="catalog-course-card__metric">
            <BookOpen size={13} />
            <span>
              {contentBlockCount} {contentBlockCount === 1 ? "bloque" : "bloques"}
            </span>
          </div>
        </div>

        <div className="catalog-course-card__actions">
          {buttons.map((action) => (
            <React.Fragment key={action.id}>
              <Button
                variant="ghost"
                size="sm"
                disabled={action.disabled}
                title={action.title}
                style={action.danger && !action.disabled ? { color: "var(--danger)" } : undefined}
                onClick={action.onClick}
              >
                {action.label}
              </Button>
            </React.Fragment>
          ))}
          {action}
          {menuItems.length > 0 && (
            <>
              <ActionMenu items={menuItems} ariaLabel={`Más acciones de ${course.title}`} />
            </>
          )}
        </div>
      </div>
    </Card>
  );
};
