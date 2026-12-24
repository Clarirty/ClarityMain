import React, { useState } from "react";
import { BookOpen, Eye, Image as ImageIcon, MessageSquareWarning } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { versionLabel } from "../../utils/courseVersions";
import CourseActionsMenu from "../CourseActionsMenu/CourseActionsMenu";
import CourseStatusBadge from "../CourseStatusBadge/CourseStatusBadge";
import { courseCardModel } from "./courseCardModel";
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
 * @param {string} [ownerName] de quién son los cursos en el panel de proveedor
 * @param {object} handlers   onPreview, onEdit, onDelete, onSubmitReview, onReview, onClaim, onRelease, onHistory, onWithdraw, onNewVersion, onVersions
 */
export const CourseCard = ({ course, family, canCreateVersion, currentReviewerId = null, reviewMode = false, ownerName = null, action, ...handlers }) => {
  const [failedImage, setFailedImage] = useState(null);
  const claimedByMe = Boolean(course.review_claimed_by) && course.review_claimed_by === currentReviewerId;
  const { versionCount, currentVersion, primary, primaryIsMain, menuItems, blocks, duration, topic, ownerLabel, pendingReview, isMandatory, showStatus } =
    courseCardModel(course, { family, canCreateVersion, currentReviewerId, reviewMode, handlers });
  const owner = ownerLabel ?? ownerName;
  const isArchived = course.status === "archived";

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
        ) : course.thumbnail_url ? (
          <div className="catalog-course-card__placeholder">
            <ImageIcon size={22} aria-hidden="true" className="catalog-course-card__placeholder-icon" />
          </div>
        ) : (
          <div className="catalog-course-card__placeholder catalog-course-card__placeholder--none">
            <BookOpen size={22} aria-hidden="true" />
            <span>Sin portada</span>
          </div>
        )}
      </div>

      <div className="catalog-course-card__body">
        <div className="catalog-course-card__top">
          <div className="catalog-course-card__badges">
            {showStatus && <CourseStatusBadge course={course} reviewMode={reviewMode} />}
            {pendingReview && <Badge variant="info">Por revisar</Badge>}
            {isMandatory && <Badge variant="neutral">Obligatorio</Badge>}
            {versionCount > 1 && <Badge variant="neutral">{versionLabel(course)}</Badge>}
            {reviewMode && isArchived && <Badge variant="neutral">Reemplazado</Badge>}
          </div>
          <CourseActionsMenu items={menuItems} title={course.title} />
        </div>

        <h3 className="catalog-course-card__title">{course.title}</h3>
        {course.opportunity?.is_reinforcement && <Badge variant="warning">Refuerzo de tu plan</Badge>}
        {course.opportunity?.enrollment_origin === "company" && <Badge variant="primary">Asignado por tu empresa</Badge>}
        {course.opportunity?.matches_personal_goal && <Badge variant="info">Relacionado con tus objetivos</Badge>}

        <div className="catalog-course-card__facts">
          {topic && <span>{topic}</span>}
          <span>
            {blocks} {blocks === 1 ? "bloque" : "bloques"}
            {duration ? ` · ${duration}` : ""}
          </span>
          {owner && <span title="Producido por">{owner}</span>}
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
          <p className="catalog-course-card__note catalog-course-card__note--danger">
            <MessageSquareWarning size={12} aria-hidden="true" />
            <span><span className="catalog-course-card__sr">Motivo del rechazo: </span>{course.review_notes}</span>
          </p>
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
