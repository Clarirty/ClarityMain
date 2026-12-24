import React, { useEffect, useMemo, useState } from "react";
import { CircleCheck, CircleX, Clock, GitBranch, Undo2, UserCheck, UserMinus } from "lucide-react";
import { Spinner } from "@/components/feedback";
import { Badge, InlineEmpty, SlideOver } from "@/components/ui";
import { REVIEW_EVENT_LABEL } from "../../constants/courseConfig";
import "./CourseReviewHistoryDialog.css";

const EVENT_STYLE = {
  submitted: ["info", Clock],
  withdrawn: ["neutral", Undo2],
  claimed: ["info", UserCheck],
  released: ["neutral", UserMinus],
  approved: ["success", CircleCheck],
  rejected: ["danger", CircleX],
  version_created: ["neutral", GitBranch],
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
    <SlideOver
      isOpen
      onClose={onClose}
      title="Historial de revisión"
      description={course.title}
      size="md"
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
            {visibleEvents.map((event) => {
              const [variant, Icon] = EVENT_STYLE[event.event] ?? ["neutral", Clock];
              return (
                <li key={event.id}>
                  <div className="review-history__head">
                    <Badge variant={variant}><Icon size={12} aria-hidden="true" />{REVIEW_EVENT_LABEL[event.event] ?? event.event}</Badge>
                    <span className="review-history__meta">{formatDateTime(event.created_at)} · {event.actor_name ?? "Alguien"}</span>
                  </div>
                  {event.notes && <p className="review-history__notes">«{event.notes}»</p>}
                  {hasSeveralVersions && <p className="review-history__notes">Versión {event.version}</p>}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </SlideOver>
  );
};

export default CourseReviewHistoryDialog;
