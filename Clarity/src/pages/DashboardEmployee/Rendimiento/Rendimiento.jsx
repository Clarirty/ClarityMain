import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { LineChart } from "lucide-react";
import { getPerformance } from "./services/rendimientoService";
import { LoadError, Skeleton } from "@/components/feedback";
import { EmptyState, Button } from "@/components/ui";
import PerformanceSummary from "./components/PerformanceSummary/PerformanceSummary";
import CompetencyList from "./components/CompetencyList/CompetencyList";
import ProgressChart from "./components/ProgressChart/ProgressChart";
import { DEFAULT_SELECTION, lowestFirst, seriesStyles } from "./components/ProgressChart/series";
import "./Rendimiento.css";

/**
 * Rendimiento — el detalle por competencia (el panel principal ya muestra la evolución general y el mapa).
 * Arriba un resumen; luego una sola lista de competencias, de la más baja a la más alta; y abajo la gráfica,
 * con el promedio y las competencias que se marcan en la lista.
 * Un retroceso se ve en rojo; solo lo que mejoró se ve en verde.
 */
const Rendimiento = ({ basePath = "/employee" }) => {
  const [performance, setPerformance] = useState(null);
  const [error, setError] = useState("");
  // Competencias marcadas para la gráfica; null = aún no se tocó nada (se muestran las más bajas).
  const [picked, setPicked] = useState(null);

  // Cadena de promesas (y no async/await): los cambios de estado quedan fuera del efecto que la llama.
  const load = useCallback(
    (signal) =>
      getPerformance(signal)
        .then((data) => {
          setPerformance(data);
          setError("");
        })
        .catch((cause) => {
          if (cause.name !== "AbortError") setError(cause.message || "No pudimos cargar tu rendimiento.");
        }),
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const retry = () => { setError(""); setPerformance(null); load(); };

  const competencies = useMemo(() => performance?.competencies || [], [performance]);
  const styles = useMemo(() => seriesStyles(competencies), [competencies]);
  const selected = picked ?? lowestFirst(competencies).slice(0, DEFAULT_SELECTION).map(item => item.skill_id);
  const toggle = skillId => setPicked(selected.includes(skillId) ? selected.filter(id => id !== skillId) : [...selected, skillId]);

  const header = (subtitle = true) => (
    <header className="rendimiento-head">
      <h1>Rendimiento</h1>
      {subtitle && <p>Cómo vas frente a lo que pide tu cargo</p>}
    </header>
  );

  if (error) {
    return (
      <div className="rendimiento-container">
        {header(false)}
        <div className="load-error-card"><LoadError title="No pudimos cargar tu rendimiento" description={`${error} Lo que ya guardaste está a salvo; intenta de nuevo.`} onRetry={retry} /></div>
      </div>
    );
  }

  if (!performance) {
    return (
      <div className="rendimiento-container">
        {header()}
        <div className="rendimiento-skeleton" role="status" aria-label="Cargando rendimiento…">
          {[0, 1, 2].map(key => <Skeleton key={key} height={110} />)}
          <Skeleton height={260} className="rendimiento-skeleton__wide" />
        </div>
      </div>
    );
  }
  const threshold = performance.threshold ?? 70;

  if (!performance.hasData) {
    return (
      <div className="rendimiento-container">
        {header(false)}
        <EmptyState
          className="rendimiento-empty"
          icon={<LineChart size={24} />}
          title="Aún no hay resultados"
          description="Completa tu primer diagnóstico para ver tu nivel."
          action={<Button as={Link} to={`${basePath}/evaluaciones`} variant="secondary" size="sm">Ver evaluaciones</Button>}
        />
      </div>
    );
  }

  const hasPrevious = performance.kpis.exams > 1;
  return (
    <div className="rendimiento-container">
      {header()}
      <PerformanceSummary kpis={performance.kpis} competencies={competencies} threshold={threshold} history={performance.history} />
      <CompetencyList competencies={competencies} hasPrevious={hasPrevious} threshold={threshold} styles={styles} selected={selected} onToggle={toggle} />
      <ProgressChart history={performance.history} competencies={competencies} threshold={threshold} styles={styles} selected={selected} evaluationsPath={`${basePath}/evaluaciones`} />
    </div>
  );
};

export default Rendimiento;
