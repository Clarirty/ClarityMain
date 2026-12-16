import React, { useState, useEffect } from "react";
import { ClipboardList, History, FileQuestion, Hourglass, Info, RotateCcw } from "lucide-react";
import { getPending, getEvaluationHistory, toExamCard } from "./services/evaluacionesService";
import { SectionHeader } from "@/components/layout";
import { EmptyState, Button } from "@/components/ui";
import { LoadingState } from "@/components/feedback";
import ExamCard from "./components/ExamCard/ExamCard";
import ExamPlayer from "./components/ExamPlayer/ExamPlayer";
import HistoryCard from "./components/HistoryCard/HistoryCard";
import "./Evaluaciones.css";

/**
 * Evaluaciones — Vista principal del módulo de evaluaciones de la persona.
 * Muestra el examen diagnóstico pendiente (si la persona tiene uno publicado),
 * permite responderlo y lista el historial de resultados con su evolución.
 */
const Evaluaciones = () => {
  const [pendingExam, setPendingExam] = useState(null);
  const [examState, setExamState] = useState("none");
  const [history, setHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [takingExam, setTakingExam] = useState(false);

  // Los reintentos cambian `reloadKey`; la carga inicial ya parte en "cargando".
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getPending(), getEvaluationHistory()])
      .then(([pending, results]) => {
        if (cancelled) return;
        setPendingExam(pending.exam);
        setExamState(pending.state);
        setHistory(results);
        setError("");
      })
      .catch(cause => { if (!cancelled) setError(cause.message || "No pudimos cargar tus evaluaciones."); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const reload = () => { setIsLoading(true); setError(""); setReloadKey(key => key + 1); };
  const closePlayer = () => { setTakingExam(false); reload(); };

  if (isLoading) {
    return (
      <LoadingState label="Cargando evaluaciones…" />
    );
  }

  if (error) {
    return (
      <div className="evaluaciones-container">
        <SectionHeader title="Evaluaciones" subtitle="Tus evaluaciones miden las competencias definidas para tu cargo." />
        <EmptyState
          icon={<Info size={32} />}
          title="No pudimos cargar tus evaluaciones"
          description={error}
          action={<Button variant="outline" iconLeft={<RotateCcw size={16} />} onClick={reload}>Reintentar</Button>}
        />
      </div>
    );
  }

  if (takingExam && pendingExam) {
    return (
      <div className="evaluaciones-container">
        <SectionHeader title="Evaluación diagnóstica" subtitle="Elige la mejor respuesta para cada situación. Puedes salir y retomarla después." />
        <ExamPlayer exam={pendingExam} onFinished={closePlayer} onCancel={() => setTakingExam(false)} />
      </div>
    );
  }

  return (
    <div className="evaluaciones-container">
      <SectionHeader
        title="Evaluaciones"
        subtitle="Tus evaluaciones miden las competencias definidas para tu cargo y guían tu plan de desarrollo."
      />

      <section className="evaluaciones-section">
        <div className="eval-section-header">
          <div className="section-header__title-group">
            <span className="section-header__icon section-header__icon--purple">
              <ClipboardList size={20} />
            </span>
            <div>
              <h2 className="section-header__title">Mis Evaluaciones</h2>
              <p className="section-header__subtitle">Evaluaciones disponibles para ti en este momento.</p>
            </div>
          </div>
        </div>
        {pendingExam ? (
          <div className="exams-grid">
            <ExamCard exam={toExamCard(pendingExam)} onStart={() => setTakingExam(true)} />
          </div>
        ) : examState === "preparing" ? (
          <EmptyState
            variant="soft"
            icon={<Hourglass size={32} />}
            title="Estamos preparando tu examen"
            description="Tu examen diagnóstico está en preparación. Cuando esté listo lo verás aquí; no tienes que hacer nada."
          />
        ) : (
          <EmptyState
            variant="soft"
            icon={<ClipboardList size={32} />}
            title="Todo al día"
            description="No tienes una evaluación diagnóstica pendiente. Cuando corresponda una nueva, la verás aquí."
          />
        )}
      </section>

      <div className="evaluaciones-divider" />

      <section className="evaluaciones-section">
        <div className="eval-section-header">
          <div className="section-header__title-group">
            <span className="section-header__icon section-header__icon--teal">
              <History size={20} />
            </span>
            <div>
              <h2 className="section-header__title">Historial de Evaluaciones</h2>
              <p className="section-header__subtitle">Consulta tus calificaciones anteriores y tu evolución.</p>
            </div>
          </div>
          <span className="section-count">{history.length} evaluaciones</span>
        </div>

        {history.length === 0 ? (
          <EmptyState
            variant="soft" tone="teal"
            icon={<FileQuestion size={32} />}
            title="Tu evolución empezará aquí"
            description="Al completar tu primera evaluación podrás consultar sus resultados y avances."
          />
        ) : (
          <div className="history-list">
            {history.map((evaluation, index) => (
              <HistoryCard
                key={evaluation.id}
                evaluation={evaluation}
                previousScore={index < history.length - 1 ? history[index + 1].globalScore : undefined}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default Evaluaciones;
