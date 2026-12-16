import React from "react";
import { Modal } from "@/components/feedback";
import { Badge, Button } from "@/components/ui";
import { lessonCount } from "@/lib/courseContent";
import { COURSE_STATUS, REVIEW_STATUS, REVIEW_STATUS_VARIANT } from "../../constants/courseConfig";
import { buildCourseActions } from "../../utils/courseActions";
import { versionLabel } from "../../utils/courseVersions";
import "./CourseVersionsDialog.css";

const formatDate = (value) => (value ? new Date(value).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" }) : "");

/**
 * Administrador de versiones de un curso: todas sus versiones, de la más nueva a
 * la más antigua, cada una con las acciones que le corresponden por su estado
 * (las mismas reglas que la tarjeta: `buildCourseActions`). Al elegir una acción
 * se cierra el diálogo, porque casi todas abren otro paso (el asistente, una confirmación...).
 *
 * @param {{ versions: object[], current: object|null }} family
 * @param {object} handlers  los mismos que recibe la tarjeta
 */
const CourseVersionsDialog = ({ family, reviewMode, canCreateVersion, currentReviewerId, handlers, onClose }) => {
  const title = family.representative.title;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Versiones de «${title}»`}
      size="lg"
      footer={
        <Button variant="ghost" onClick={onClose}>
          Cerrar
        </Button>
      }
    >
      <ul className="course-versions">
        {family.versions.map((course) => {
          const isCurrent = family.current?.id === course.id;
          const statusLabel = reviewMode
            ? REVIEW_STATUS.find((status) => status.value === course.review_status)?.label
            : COURSE_STATUS.find((status) => status.value === course.status)?.label;
          const actions = buildCourseActions(course, {
            reviewMode,
            currentReviewerId,
            canCreateVersion,
            versionCount: family.versions.length,
            handlers,
            exclude: ["versions"],
          });

          return (
            <li key={course.id} className={`course-versions__item ${isCurrent ? "course-versions__item--current" : ""}`}>
              <div className="course-versions__info">
                <span className="course-versions__label">{versionLabel(course)}</span>
                <div className="course-versions__badges">
                  <Badge variant={reviewMode ? REVIEW_STATUS_VARIANT[course.review_status] : course.status === "published" ? "success" : "neutral"} size="sm">
                    {statusLabel ?? course.review_status}
                  </Badge>
                  {isCurrent && (
                    <Badge variant="success" size="sm">
                      Vigente
                    </Badge>
                  )}
                  {course.status === "archived" && (
                    <Badge variant="neutral" size="sm">
                      Archivada
                    </Badge>
                  )}
                </div>
                <span className="course-versions__meta">
                  Creada el {formatDate(course.created_at)} · {lessonCount(course)} bloques
                </span>
              </div>

              <div className="course-versions__actions">
                {actions.map((action) => (
                  <Button
                    key={action.id}
                    variant="ghost"
                    size="sm"
                    disabled={action.disabled}
                    title={action.title}
                    style={action.danger && !action.disabled ? { color: "var(--danger)" } : undefined}
                    onClick={() => {
                      onClose();
                      action.onClick();
                    }}
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
};

export default CourseVersionsDialog;
