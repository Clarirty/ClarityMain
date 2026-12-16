import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, GitBranch, Send, Undo2, UserCheck, UserMinus, XCircle } from "lucide-react";
import { Modal, Spinner } from "@/components/feedback";
import { Button, InlineEmpty } from "@/components/ui";
import { REVIEW_EVENT_LABEL } from "../../constants/courseConfig";
import "./CourseReviewHistoryDialog.css";

const EVENT_ICON = {
  submitted: <Send size={16} />,
  withdrawn: <Undo2 size={16} />,
  claimed: <UserCheck size={16} />,
  released: <UserMinus size={16} />,
  approved: <CheckCircle2 size={16} />,
  rejected: <XCircle size={16} />,
  version_created: <GitBranch size={16} />,
};

const formatDateTime = (value) => new Date(value).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });

/**
 * Historial de revisión de un curso: uno solo para todas sus versiones. Cada
 * evento indica a qué versión pertenece y, si el curso tiene varias, se puede
 * filtrar por versión. Lo usan los dos paneles; cada uno le pasa su propio
 * `loadEvents` (con la ruta que le corresponde).
 */
const CourseReviewHistoryDialog = ({ course, loadEvents, onClose }) => {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState(null);
  const [versionFilter, setVersionFilter] = useState("all");

  useEffect(() => {
    let cancelled = false;
    loadEvents(course.id)
      .then((data) => !cancelled && setEvents(data))
      .catch((err) => !cancelled && setError(err.message || "No pudimos cargar el historial."));
    return () => {
      cancelled = true;
    };
  }, [course.id, loadEvents]);

  // Versiones que aparecen en el historial, en el orden en que empezaron a tener movimientos.
  const versions = useMemo(() => [...new Set((events ?? []).map((event) => event.version))], [events]);
  const hasSeveralVersions = versions.length > 1;
  const visibleEvents = (events ?? []).filter((event) => versionFilter === "all" || event.version === versionFilter);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Historial de «${course.title}»`}
      size="md"
      footer={
        <Button variant="ghost" onClick={onClose}>
          Cerrar
        </Button>
      }
    >
      {error ? (
        <p className="review-history__error">{error}</p>
      ) : events === null ? (
        <div className="review-history__loading">
          <Spinner size="md" />
        </div>
      ) : events.length === 0 ? (
        <InlineEmpty>Este curso todavía no tiene movimientos de revisión.</InlineEmpty>
      ) : (
        <>
          {hasSeveralVersions && (
            <div className="review-history__filters" role="group" aria-label="Filtrar por versión">
              {["all", ...versions].map((version) => (
                <button
                  key={version}
                  type="button"
                  className={`review-history__filter ${versionFilter === version ? "review-history__filter--active" : ""}`}
                  aria-pressed={versionFilter === version}
                  onClick={() => setVersionFilter(version)}
                >
                  {version === "all" ? "Todas las versiones" : `v${version}`}
                </button>
              ))}
            </div>
          )}

          <ol className="review-history">
            {visibleEvents.map((event) => (
              <li key={event.id} className={`review-history__item review-history__item--${event.event}`}>
                <span className="review-history__icon">{EVENT_ICON[event.event]}</span>
                <div className="review-history__body">
                  <span className="review-history__title">
                    {REVIEW_EVENT_LABEL[event.event] ?? event.event}
                    {hasSeveralVersions && <span className="review-history__version">v{event.version}</span>}
                  </span>
                  <span className="review-history__meta">
                    {event.actor_name ?? "Alguien"} · {formatDateTime(event.created_at)}
                  </span>
                  {event.notes && <p className="review-history__notes">{event.notes}</p>}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </Modal>
  );
};

export default CourseReviewHistoryDialog;
