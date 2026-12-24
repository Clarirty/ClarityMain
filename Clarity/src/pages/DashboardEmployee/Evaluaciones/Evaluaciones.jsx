import React, { useState, useEffect } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { CircleCheck, ClipboardCheck, Clock, RotateCcw, TriangleAlert } from "lucide-react";
import { getPending, getEvaluationHistory, toExamCard } from "./services/evaluacionesService";
import { SectionBlock } from "@/components/layout";
import { EmptyState, Button } from "@/components/ui";
import { Alert, LoadError, Skeleton } from "@/components/feedback";
import ExamCard from "./components/ExamCard/ExamCard";
import ExamPlayer from "./components/ExamPlayer/ExamPlayer";
import HistoryCard from "./components/HistoryCard/HistoryCard";
import "./Evaluaciones.css";

const SUBTITLE = "Diagnósticos para saber dónde estás. No son para calificarte.";

const PageHead = ({ subtitle = true }) => (
  <header className="evaluaciones-head">
    <h1>Evaluaciones</h1>
    {subtitle && <p>{SUBTITLE}</p>}
  </header>
);

/** El enlace solo existe dentro de la aplicación (con enrutador). */
const PerformanceLink = () => (useInRouterContext()
  ? <Link className="evaluaciones-link" to="/employee/rendimiento">Ver mi rendimiento</Link>
  : null);

/**
 * Evaluaciones — Vista principal del módulo de evaluaciones de la persona.
 * Muestra el examen diagnóstico pendiente (si la persona tiene uno publicado),
 * permite responderlo y lista el historial de resultados con su evolución.
 */
const Evaluaciones = () => {
  const [pending, setPending] = useState({ exam: null, state: "none" });
  const [history, setHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [takingExam, setTakingExam] = useState(false);

  // Los reintentos cambian `reloadKey`; la carga inicial ya parte en "cargando".
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // El historial puede fallar sin impedir que la persona responda su examen.
    Promise.allSettled([getPending(), getEvaluationHistory()]).then(([next, results]) => {
      if (cancelled) return;
      if (next.status === "rejected") {
        setError(next.reason?.message || "No se pudo conectar con el servidor.");
      } else {
        setPending(next.value);
        setError("");
        if (results.status === "fulfilled") { setHistory(results.value); setHistoryError(""); }
        else setHistoryError(results.reason?.message || "No se pudo conectar con el servidor.");
      }
      setIsLoading(false);
    });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const reload = () => { setIsLoading(true); setError(""); setReloadKey(key => key + 1); };
  const closePlayer = () => { setTakingExam(false); reload(); };

  if (takingExam && pending.exam) {
    return <ExamPlayer exam={pending.exam} onFinished={closePlayer} onCancel={closePlayer} />;
  }

  if (isLoading) {
    return (
      <div className="evaluaciones-container">
        <PageHead />
        <div className="exams-grid" role="status" aria-label="Cargando evaluaciones…">
          {[0, 1, 2].map(key => <Skeleton key={key} height={180} />)}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="evaluaciones-container">
        <PageHead subtitle={false} />
        <div className="load-error-card">
          <LoadError title="No pudimos cargar tus evaluaciones" description={`${error} Lo que ya guardaste está a salvo; intenta de nuevo.`} onRetry={reload} />
        </div>
      </div>
    );
  }

  const { exam, state } = pending;
  const nothingYet = !exam && state !== "preparing" && history.length === 0 && !historyError;

  return (
    <div className="evaluaciones-container">
      {historyError && (
        <Alert variant="warning" icon={<TriangleAlert size={18} />}>
          <span className="evaluaciones-stale">
            <span><strong>No pudimos cargar tu historial</strong>{historyError}</span>
            <Button size="sm" variant="outline" onClick={reload}>Reintentar</Button>
          </span>
        </Alert>
      )}
      <PageHead subtitle={!nothingYet} />

      {nothingYet ? (
        <EmptyState
          className="evaluaciones-empty"
          icon={<ClipboardCheck size={24} />}
          title="Aún no tienes evaluaciones"
          description="Cuando tu empresa active un diagnóstico lo verás aquí."
        />
      ) : (
        <>
          {exam ? (
            <SectionBlock title="Mis evaluaciones">
              <div className="exams-grid">
                <ExamCard exam={toExamCard(exam)} questionIds={exam.questions.map(question => question.id)} onStart={() => setTakingExam(true)} />
              </div>
            </SectionBlock>
          ) : state === "preparing" ? (
            <EmptyState
              className="evaluaciones-empty"
              icon={<Clock size={24} />}
              title="Estamos preparando tu examen"
              description="Lo armamos según tu cargo. No tienes que hacer nada; puedes seguir en otra sección."
              action={<Button variant="secondary" size="sm" iconLeft={<RotateCcw size={14} />} onClick={reload}>Actualizar</Button>}
            />
          ) : (
            <EmptyState
              className="evaluaciones-empty"
              icon={<CircleCheck size={24} />}
              title="Todo al día"
              description="No tienes evaluaciones pendientes. Cuando corresponda una nueva, la verás aquí."
              action={<PerformanceLink />}
            />
          )}

          {!historyError && (
            <SectionBlock title="Historial">
              {history.length === 0 ? (
                <EmptyState
                  className="evaluaciones-empty"
                  title="Tu evolución empezará aquí"
                  description="Al completar tu primera evaluación podrás consultar sus resultados y avances."
                />
              ) : (
                <ul className="history-list">
                  {history.map((evaluation, index) => (
                    <HistoryCard
                      key={evaluation.id}
                      evaluation={evaluation}
                      previousScore={index < history.length - 1 ? history[index + 1].globalScore : undefined}
                    />
                  ))}
                </ul>
              )}
            </SectionBlock>
          )}
        </>
      )}
    </div>
  );
};

export default Evaluaciones;
