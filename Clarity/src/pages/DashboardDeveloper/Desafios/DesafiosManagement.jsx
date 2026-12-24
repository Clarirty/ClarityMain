import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, Play, RotateCcw, Search, Target, Users } from "lucide-react";
import { SectionHeader } from "@/components/layout";
import { Input, Select } from "@/components/form";
import { Badge, Button, DataTable, EmptyState } from "@/components/ui";
import { LoadingState, useConfirm, useToast } from "@/components/feedback";
import ChallengePlayer from "@/features/challenges/components/ChallengePlayer/ChallengePlayer";
import { listManagedChallenges, setChallengePublication } from "@/features/challenges/services/challengeService";
import ChallengeDemandPanel from "@/features/challenges/components/ChallengeDemandPanel/ChallengeDemandPanel";
import { plural } from "@/lib/plural";
import { filterChallenges, publicationState, sameCompetency, uniqueSorted } from "./desafiosFilters";
import "./DesafiosManagement.css";

/**
 * Developer › Desafíos. Los desafíos se crean en el código (revisados por PR); aquí se prueban sin guardar nada
 * y se publican o retiran. Cada publicación queda registrada con quién la hizo.
 * Arriba, un botón abre qué competencias piden desafíos (según el diagnóstico de la gente); los que están sin
 * publicar y alguien necesita llevan un ⚠ en la esquina.
 */
const STATE_PILLS = [
  { value: "", label: "Todos" },
  { value: "draft", label: "Borradores" },
  { value: "published", label: "Publicados" },
  { value: "needed", label: "Con demanda" },
  { value: "outdated", label: "Versión nueva" },
  { value: "retired", label: "Retirados" },
];

// En la tabla el estado va corto; el detalle (versión) queda en el título de la etiqueta.
const SHORT_STATE = { published: "Publicado", draft: "Borrador", retired: "Retirado" };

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
  const coveredCount = demand?.competencies ? demand.competencies.filter((item) => item.published >= demand.target).length : 0;
  const uncoveredItems = demand?.competencies ? demand.competencies.filter((item) => item.published < demand.target).sort((a, b) => b.people - a.people) : [];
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
      level: 1,
      consequences: [
        `«${challenge.title}» (versión ${challenge.version}) aparecerá en Desafíos para todas las personas.`,
        ...(challenge.needed > 0 ? [`${plural(challenge.needed, "persona con la competencia bajo la meta podrá verlo", "personas con la competencia bajo la meta podrán verlo")}.`] : []),
        "Puedes despublicarlo cuando quieras.",
      ],
      confirmLabel: "Publicar",
    } : {
      title: "Despublicar desafío",
      level: 1,
      consequences: [`«${challenge.title}» deja de verse en Desafíos.`, "El avance y los puntajes de cada persona se conservan."],
      confirmLabel: "Despublicar",
    });
    if (!accepted) return;
    setSavingId(challenge.id);
    try {
      const data = await setChallengePublication(challenge.id, status);
      setChallenges(data.challenges);
      setCoverage(data.coverage || null);
      setDemand(data.demand || null);
      toast.success(publishing ? "Desafío publicado." : "Desafío despublicado.");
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
      subtitle="Se crean en código. Aquí se prueban y se publican."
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
      {demand && demand.competencies?.length > 0 && (
        <div className="desafios-admin__coverage">
          <section className="desafios-admin__panel" aria-labelledby="desafios-cobertura">
            <h2 id="desafios-cobertura" className="desafios-admin__panel-title">Cobertura por competencia</h2>
            <div className="desafios-admin__panel-body">
              <div className="desafios-admin__coverage-line">
                <span><strong>{coveredCount} {coveredCount === 1 ? "cubierta" : "cubiertas"}</strong> de {demand.competencies.length} competencias bajo la meta</span>
                <span className="desafios-admin__muted">{uncoveredItems.length} sin cubrir</span>
              </div>
              <div className="desafios-admin__bar" role="img" aria-label={`${coveredCount} de ${demand.competencies.length} competencias cubiertas`}>
                <span style={{ width: `${(coveredCount / demand.competencies.length) * 100}%` }} />
              </div>
              <p className="desafios-admin__muted">Cubierta: tiene {demand.target} desafíos publicados. Cuenta quien quedó bajo {demand.threshold}% en su último diagnóstico.</p>
            </div>
          </section>
          <section className="desafios-admin__panel" aria-labelledby="desafios-sin-cubrir">
            <h2 id="desafios-sin-cubrir" className="desafios-admin__panel-title">Sin cubrir</h2>
            {uncoveredItems.length === 0 ? (
              <p className="desafios-admin__panel-body desafios-admin__muted">Todas las competencias que piden desafíos están cubiertas.</p>
            ) : (
              <ul className="desafios-admin__uncovered">
                {uncoveredItems.slice(0, 4).map((item) => (
                  <li key={item.competency}>
                    <span>{item.competency}</span>
                    <Badge variant="warning">{plural(item.people, "persona bajo la meta", "personas bajo la meta")}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {challenges.length === 0 ? (
        <EmptyState icon={<Target size={32} />} title="Todavía no hay desafíos en el catálogo" description="Cuando se agregue uno en el código aparecerá aquí para probarlo y publicarlo." />
      ) : (
        <div className="desafios-admin__box">
          <div className="desafios-admin__toolbar" role="search">
            <div className="desafios-admin__search">
              <Input size="sm" iconLeft={<Search size={16} aria-hidden="true" />} placeholder="Buscar desafío" aria-label="Buscar desafío" value={query} onChange={(event) => setQuery(event.target.value)} fullWidth />
            </div>
            <Select className="desafios-admin__select" ariaLabel="Competencia" options={[{ value: "", label: "Todas las competencias" }, ...competencies.map((value) => ({ value, label: value }))]} value={competency} onChange={setCompetency} placeholder="Todas las competencias" />
            <Select className="desafios-admin__select" ariaLabel="Formato" options={[{ value: "", label: "Todos los formatos" }, ...formats.map((value) => ({ value, label: value }))]} value={format} onChange={setFormat} placeholder="Todos los formatos" />
            <div className="filter-bar__pills" role="group" aria-label="Estado del desafío">
              {STATE_PILLS.map((pill) => (
                <button key={pill.value || "all"} type="button" className={`filter-pill ${stateFilter === pill.value ? "active" : ""}`} aria-pressed={stateFilter === pill.value} onClick={() => setStateFilter(pill.value)}>
                  {pill.label}
                </button>
              ))}
            </div>
            <span className="desafios-admin__count" aria-live="polite">
              {filtering ? `${visible.length} de ${challenges.length} desafíos` : plural(challenges.length, "desafío", "desafíos")}
            </span>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={<Target size={32} />}
              title="Ningún desafío coincide"
              description="Prueba otra competencia o quita los filtros."
              action={<Button variant="secondary" size="sm" onClick={clearFilters}>Limpiar filtros</Button>}
            />
          ) : (
            <DataTable className="desafios-admin__table">
              <thead>
                <tr>
                  <th>Desafío</th>
                  <th className="desafios-admin__col-competency">Competencia</th>
                  <th className="desafios-admin__col-engine">Motor</th>
                  <th className="desafios-admin__col-usage">Uso</th>
                  <th>Estado</th>
                  <th className="col-actions">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((challenge) => {
                  const state = publicationState(challenge);
                  return (
                    <tr key={challenge.id}>
                      <td>
                        <div className="desafios-admin__title">{challenge.title}</div>
                        {challenge.needed > 0 && !challenge.visible && (
                          <span
                            className="desafios-admin__needed"
                            role="img"
                            aria-label={`Se necesita: ${plural(challenge.needed, "persona tiene", "personas tienen")} esta competencia bajo la meta`}
                          >
                            <Users size={12} aria-hidden="true" /> {plural(challenge.needed, "persona lo necesita", "personas lo necesitan")} y no lo ven: falta publicar
                          </span>
                        )}
                      </td>
                      <td className="desafios-admin__col-competency">{challenge.competency}</td>
                      <td className="desafios-admin__mono desafios-admin__col-engine">{challenge.format}</td>
                      <td className="desafios-admin__muted desafios-admin__col-usage">{challenge.stats.started} lo empezaron · {challenge.stats.completed} lo completaron</td>
                      <td>
                        <Badge variant={state.variant} title={state.label}>
                          {state.key === "outdated" ? `Versión ${challenge.version} sin publicar` : SHORT_STATE[state.key]}
                        </Badge>
                      </td>
                      <td className="col-actions">
                        <div className="desafios-admin__actions">
                          <Button variant="secondary" size="sm" iconLeft={<Play size={14} />} onClick={() => setPreviewId(challenge.id)}>Probar</Button>
                          {!challenge.visible && (
                            <Button size="sm" loading={savingId === challenge.id} onClick={() => changePublication(challenge, "published")}>
                              Publicar
                            </Button>
                          )}
                          {challenge.publication?.status === "published" && (
                            <Button variant="ghost" size="sm" loading={savingId === challenge.id} onClick={() => changePublication(challenge, "retired")}>
                              Despublicar
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          )}
        </div>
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
