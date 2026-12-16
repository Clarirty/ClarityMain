import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, Info, RotateCcw, Target } from "lucide-react";
import { SectionHeader } from "@/components/layout";
import { FilterBar } from "@/components/form";
import { Badge, Button, EmptyState } from "@/components/ui";
import { LoadingState, useConfirm, useToast } from "@/components/feedback";
import ChallengePlayer from "@/features/challenges/components/ChallengePlayer/ChallengePlayer";
import { listManagedChallenges, setChallengePublication } from "@/features/challenges/services/challengeService";
import ChallengeCover from "@/features/challenges/components/ChallengeCover/ChallengeCover";
import ChallengeDemandPanel from "@/features/challenges/components/ChallengeDemandPanel/ChallengeDemandPanel";
import { plural } from "@/lib/plural";
import { filterChallenges, publicationState, sameCompetency, STATE_OPTIONS, uniqueSorted } from "./desafiosFilters";
import "./DesafiosManagement.css";

/**
 * Developer › Desafíos. Los desafíos se crean en el código (revisados por PR); aquí se prueban sin guardar nada
 * y se publican o retiran. Cada publicación queda registrada con quién la hizo.
 * Arriba, un botón abre qué competencias piden desafíos (según el diagnóstico de la gente); los que están sin
 * publicar y alguien necesita llevan un ⚠ en la esquina.
 */
const DesafiosManagement = () => {
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const [challenges, setChallenges] = useState([]);
  const [coverage, setCoverage] = useState(null);
  const [demand, setDemand] = useState(null);
  const [demandOpen, setDemandOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [previewId, setPreviewId] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [query, setQuery] = useState("");
  const [competency, setCompetency] = useState("");
  const [format, setFormat] = useState("");
  const [stateFilter, setStateFilter] = useState("");

  const competencies = useMemo(() => uniqueSorted(challenges.map((item) => item.competency)), [challenges]);
  const formats = useMemo(() => uniqueSorted(challenges.map((item) => item.format)), [challenges]);
  const visible = useMemo(
    () => filterChallenges(challenges, { query, competency, format, state: stateFilter }),
    [challenges, query, competency, format, stateFilter],
  );
  const filtering = Boolean(query || competency || format || stateFilter);
  const clearFilters = () => { setQuery(""); setCompetency(""); setFormat(""); setStateFilter(""); };

  useEffect(() => {
    let cancelled = false;
    listManagedChallenges()
      .then((data) => { if (!cancelled) { setChallenges(data.challenges); setCoverage(data.coverage || null); setDemand(data.demand || null); setError(""); } })
      .catch((cause) => { if (!cancelled) setError(cause.message || "No pudimos cargar los desafíos."); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const changePublication = async (challenge, status) => {
    const publishing = status === "published";
    const accepted = await confirm(publishing ? {
      title: "Publicar desafío",
      description: `"${challenge.title}" (versión ${challenge.version}) quedará disponible en Desafíos para todas las personas.`,
      confirmLabel: "Publicar",
    } : {
      title: "Retirar desafío",
      description: `"${challenge.title}" dejará de verse en Desafíos. El avance y los puntajes de cada persona se conservan.`,
      confirmLabel: "Retirar",
      tone: "danger",
    });
    if (!accepted) return;
    setSavingId(challenge.id);
    try {
      const data = await setChallengePublication(challenge.id, status);
      setChallenges(data.challenges);
      setCoverage(data.coverage || null);
      setDemand(data.demand || null);
      toast.success(publishing ? "Desafío publicado." : "Desafío retirado.");
    } catch (cause) {
      toast.error(cause.message || "No pudimos cambiar la publicación.");
    } finally {
      setSavingId(null);
    }
  };

  if (previewId) {
    return <ChallengePlayer challengeId={previewId} mode="preview" onExit={() => setPreviewId(null)} />;
  }

  // Desde el panel: muestra los desafíos de esa competencia (con el nombre tal como está en el catálogo).
  const showCompetency = (name) => {
    const match = competencies.find((item) => sameCompetency(item, name));
    if (match) { clearFilters(); setCompetency(match); }
    setDemandOpen(false);
  };

  const demandButton = demand && challenges.length > 0 && (
    <Button
      variant="outline"
      size="sm"
      className="desafios-admin__demand"
      iconLeft={demand.uncovered > 0 ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
      onClick={() => setDemandOpen(true)}
      aria-label={`Competencias que piden desafíos: ${demand.uncovered > 0 ? plural(demand.uncovered, "sin cubrir", "sin cubrir") : "todas cubiertas"}`}
    >
      Competencias que piden desafíos
      {demand.uncovered > 0 && <span className="desafios-admin__demand-count" aria-hidden="true">{demand.uncovered}</span>}
    </Button>
  );

  const header = (
    <SectionHeader
      title="Desafíos"
      subtitle="Ejercicios prácticos que el servidor corrige. Se crean en el código, revisados por PR; aquí se prueban y se publican."
      actions={demandButton || null}
    />
  );

  if (isLoading) return <LoadingState label="Cargando desafíos…" />;

  if (error) {
    return (
      <div className="desafios-admin">
        {header}
        <EmptyState
          icon={<Info size={32} />}
          title="No pudimos cargar los desafíos"
          description={error}
          action={<Button variant="outline" iconLeft={<RotateCcw size={16} />} onClick={() => { setIsLoading(true); setReloadKey((key) => key + 1); }}>Reintentar</Button>}
        />
      </div>
    );
  }

  return (
    <div className="desafios-admin">
      {header}
      {challenges.length > 0 && (
        <div className="desafios-admin__filters">
          <FilterBar
            search={{ placeholder: "Buscar por título, competencia o id…", value: query, onChange: setQuery }}
            selects={[
              { placeholder: "Todas las competencias", options: competencies, value: competency, onChange: setCompetency },
              { placeholder: "Todos los formatos", options: formats, value: format, onChange: setFormat },
              { placeholder: "Todos los estados", options: STATE_OPTIONS, value: stateFilter, onChange: setStateFilter },
            ]}
          />
          <p className="desafios-admin__count" aria-live="polite">
            {filtering ? `${visible.length} de ${challenges.length} desafíos` : `${challenges.length} ${challenges.length === 1 ? "desafío" : "desafíos"} en el catálogo`}
          </p>
        </div>
      )}
      {challenges.length === 0 ? (
        <EmptyState icon={<Target size={32} />} title="Todavía no hay desafíos en el catálogo" description="Cuando se agregue uno en el código aparecerá aquí para probarlo y publicarlo." />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Target size={32} />}
          title="Ningún desafío coincide con los filtros"
          description="Prueba con otra búsqueda o quita los filtros."
          action={<Button variant="outline" onClick={clearFilters}>Quitar filtros</Button>}
        />
      ) : (
        <ul className="desafios-admin__list">
          {visible.map((challenge) => {
            const state = publicationState(challenge);
            return (
              <li key={challenge.id} className="desafios-admin__item">
                <div className="desafios-admin__cover">
                  <ChallengeCover cover={challenge.cover} />
                  <Badge variant={state.variant} className="desafios-admin__state">{state.label}</Badge>
                  {challenge.needed > 0 && (
                    <span
                      className="desafios-admin__needed"
                      role="img"
                      aria-label={`Se necesita: ${plural(challenge.needed, "persona tiene", "personas tienen")} esta competencia bajo la meta`}
                      title={`${plural(challenge.needed, "persona tiene", "personas tienen")} esta competencia bajo la meta y no lo ven: falta publicarlo`}
                    >
                      <AlertTriangle size={15} aria-hidden="true" />
                    </span>
                  )}
                </div>
                <div className="desafios-admin__info">
                  <span className="desafios-admin__meta">{challenge.format} · {challenge.level} · {challenge.minutes} min</span>
                  <span className="desafios-admin__competency">{challenge.competency}</span>
                  <h2 className="desafios-admin__title">{challenge.title}</h2>
                  <p className="desafios-admin__summary">{challenge.summary}</p>
                  <div className="desafios-admin__facts">
                    <span><strong>{challenge.stats.started}</strong> lo empezaron</span>
                    <span><strong>{challenge.stats.completed}</strong> lo completaron</span>
                  </div>
                </div>
                <div className="desafios-admin__actions">
                  <Button variant="outline" size="sm" iconLeft={<Eye size={16} />} onClick={() => setPreviewId(challenge.id)}>Probar</Button>
                  {!challenge.visible && (
                    <Button size="sm" loading={savingId === challenge.id} onClick={() => changePublication(challenge, "published")}>
                      Publicar versión {challenge.version}
                    </Button>
                  )}
                  {challenge.publication?.status === "published" && (
                    <Button variant="ghost" size="sm" loading={savingId === challenge.id} onClick={() => changePublication(challenge, "retired")}>
                      Retirar
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ChallengeDemandPanel
        isOpen={demandOpen}
        onClose={() => setDemandOpen(false)}
        demand={demand}
        shortToday={coverage?.today?.short || 0}
        onShow={showCompetency}
      />
      {confirmDialog}
    </div>
  );
};

export default DesafiosManagement;
