import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { Info, RotateCcw, TrendingUp } from "lucide-react";
import { getPerformance } from "./services/rendimientoService";
import { LoadingState } from "@/components/feedback";
import { EmptyState, Button } from "@/components/ui";
import PerformanceSummary from "./components/PerformanceSummary/PerformanceSummary";
import CompetencyList from "./components/CompetencyList/CompetencyList";
import ProgressChart from "./components/ProgressChart/ProgressChart";
import { DEFAULT_SELECTION, lowestFirst, seriesStyles } from "./components/ProgressChart/series";
import "./Rendimiento.css";

/**
 * Rendimiento — el detalle por competencia (el panel principal ya muestra la evolución general y el mapa).
 * Arriba un resumen; luego una sola lista de competencias, de la más baja a la más alta, con un filtro
 * Todas / Para reforzar / En meta; y abajo la gráfica, que muestra las competencias que se marcan en la lista.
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

  const header = (
    <header className="rendimiento-head">
      <h1>Rendimiento</h1>
      <p>Cómo vas en cada competencia: cuáles están en la meta, cuáles conviene reforzar y cómo cambiaron entre tus exámenes diagnósticos.</p>
    </header>
  );

  if (error) {
    return (
      <div className="rendimiento-container">
        {header}
        <EmptyState variant="soft" icon={<Info size={32} />} title="No pudimos cargar tu rendimiento" description={error} action={<Button variant="outline" iconLeft={<RotateCcw size={16} />} onClick={retry}>Reintentar</Button>} />
      </div>
    );
  }

  if (!performance) return <div className="rendimiento-container">{header}<LoadingState label="Cargando rendimiento…" /></div>;
  const threshold = performance.threshold ?? 70;

  if (!performance.hasData) {
    return (
      <div className="rendimiento-container">
        {header}
        <EmptyState
          variant="soft"
          icon={<TrendingUp size={32} />}
          title="Tu evolución empezará aquí"
          description="Cuando completes tu primer examen diagnóstico verás tu punto de partida; con el siguiente podrás comparar cuánto avanzaste."
          action={<Button as={Link} to={`${basePath}/evaluaciones`} variant="outline">Ir a Evaluaciones</Button>}
        />
      </div>
    );
  }

  const hasPrevious = performance.kpis.exams > 1;
  return (
    <div className="rendimiento-container">
      {header}
      <PerformanceSummary kpis={performance.kpis} competencies={competencies} threshold={threshold} />
      <CompetencyList competencies={competencies} hasPrevious={hasPrevious} threshold={threshold} styles={styles} selected={selected} onToggle={toggle} />
      <ProgressChart history={performance.history} competencies={competencies} threshold={threshold} styles={styles} selected={selected} />
    </div>
  );
};

export default Rendimiento;
