import React, { useMemo, useState } from "react";
import { Alert, ConfirmActionModal, Modal } from "@/components/feedback";
import { Select } from "@/components/form";
import { Badge, Button, DataTable } from "@/components/ui";
import "./TaxonomyReplaceDialog.css";

const NO_REPLACEMENT = "__none__";
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** "2 cursos · 3 exámenes de 2 personas · …" con solo lo que la habilidad usa. */
function usageText(usage) {
  const parts = [];
  if (usage.courses) parts.push(plural(usage.courses, "curso", "cursos"));
  if (usage.exams) parts.push(`${plural(usage.exams, "examen", "exámenes")} de ${plural(usage.people, "persona", "personas")}`);
  if (usage.bank_questions) parts.push(plural(usage.bank_questions, "pregunta del banco", "preguntas del banco"));
  if (usage.banks) parts.push(plural(usage.banks, "banco automático", "bancos automáticos"));
  if (usage.needs) parts.push(`${plural(usage.needs, "necesidad de contenido", "necesidades de contenido")}${usage.open_needs ? ` (${usage.open_needs} ${usage.open_needs === 1 ? "abierta" : "abiertas"})` : ""}`);
  if (usage.job_titles) parts.push(plural(usage.job_titles, "cargo", "cargos"));
  if (usage.goals) parts.push(plural(usage.goals, "interés de una persona", "intereses de personas"));
  return parts.join(" · ");
}

const ListDetails = ({ summary, items, render }) =>
  items.length > 0 && (
    <details className="taxonomy-replace__details">
      <summary>{summary}</summary>
      <ul>{items.map(render)}</ul>
    </details>
  );

/** Lo que entra o lo que sale, una al lado de la otra. */
const ChangeBox = ({ title, items, label, variant }) => (
  <section className="taxonomy-replace__box" aria-label={title}>
    <h4>{title} ({items.length})</h4>
    {items.length === 0 ? <p className="taxonomy-replace__meta">Ninguna.</p> : (
      <ul>
        {items.map((item) => <li key={item.id ?? item.skill}><span>{item.skill}</span><Badge variant={variant}>{label}</Badge></li>)}
      </ul>
    )}
  </section>
);

/**
 * Cargar o reemplazar la taxonomía con la lista final de un archivo.
 *
 * Muestra el plan antes de cambiar nada: cuántas siguen (conservan todo lo suyo), cuántas son nuevas,
 * cuáles se borran porque nadie las usa y, para cada habilidad que sale y se usa, a cuál de la lista
 * final pasa lo suyo o si se quita "sin reemplazo". No deja aplicar si el archivo tiene filas por
 * corregir, si falta la competencia de un desafío o si la IA está generando exámenes.
 *
 * `plan`: { loading } | { data } | { error }.
 */
const TaxonomyReplaceDialog = ({ isOpen, fileName, problems = [], plan, applying, onClose, onApply, onChangeFile }) => {
  const [confirming, setConfirming] = useState(false);
  const data = plan?.data;
  const isLoad = data ? data.mode === "load" : false;
  const actionLabel = isLoad ? "Cargar taxonomía" : "Reemplazar taxonomía";
  const title = isLoad ? "Cargar taxonomía" : "Importar y reemplazar taxonomía";
  const [choices, setChoices] = useState({});

  const targetOptions = useMemo(() => {
    const names = [...(data?.kept ?? []).map((item) => item.skill), ...(data?.created ?? []).map((item) => item.skill)];
    names.sort((a, b) => a.localeCompare(b, "es"));
    return [{ value: NO_REPLACEMENT, label: "Sin reemplazo (se quita lo suyo)" }, ...names.map((name) => ({ value: name, label: name }))];
  }, [data]);

  const decisions = data?.decisions ?? [];
  const choiceOf = (decision) => choices[decision.id] ?? decision.suggestion ?? "";
  const pending = decisions.filter((decision) => !choiceOf(decision)).length;
  const dropped = decisions.filter((decision) => choiceOf(decision) === NO_REPLACEMENT).length;
  const canApply = Boolean(data?.canApply) && problems.length === 0 && pending === 0 && !applying;

  const apply = () => onApply(Object.fromEntries(decisions.map((decision) => {
    const choice = choiceOf(decision);
    return [decision.id, choice === NO_REPLACEMENT ? null : choice];
  })));

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={applying}>Cancelar</Button>
      {data && problems.length === 0 && (
        <Button onClick={isLoad ? apply : () => setConfirming(true)} loading={applying} disabled={!canApply}>
          {isLoad ? actionLabel : "Revisar y reemplazar"}
        </Button>
      )}
    </>
  );

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={data ? title : "Revisar la taxonomía"}
      size="md"
      footer={footer}
      closeOnOverlay={!applying}
      closeOnEscape={!applying}
      hideClose={applying}
    >
      <div className="taxonomy-replace">
        {fileName && (
          <div className="taxonomy-replace__head">
            <p className="taxonomy-replace__file">Archivo: <strong>{fileName}</strong></p>
            {onChangeFile && <Button variant="ghost" size="sm" onClick={onChangeFile} disabled={applying}>Cambiar archivo</Button>}
          </div>
        )}

        {problems.length > 0 && (
          <Alert variant="danger" title={`El archivo tiene ${plural(problems.length, "fila", "filas")} por corregir`}>
            Corrígelas en el archivo y vuelve a cargarlo. No se cambió nada.
          </Alert>
        )}

        {problems.length > 0 && (
          <>
            <DataTable>
              <thead><tr><th>Fila</th><th>Problema</th></tr></thead>
              <tbody>
                {problems.slice(0, 50).map((problem) => (
                  <tr key={problem.row}><td className="col-muted">{problem.row}</td><td><Badge variant="danger">Error</Badge> {problem.message}</td></tr>
                ))}
              </tbody>
            </DataTable>
            {problems.length > 50 && <p className="taxonomy-replace__note">…y {problems.length - 50} más.</p>}
          </>
        )}

        {problems.length === 0 && plan?.loading && <p className="taxonomy-replace__note" role="status">Revisando la lista…</p>}
        {problems.length === 0 && plan?.error && <Alert variant="danger">{plan.error}</Alert>}

        {problems.length === 0 && data && (
          <>
            <ul className="taxonomy-replace__summary">
              <li><strong>{data.summary.final}</strong> en la lista final</li>
              {!isLoad && <li><strong>{data.summary.kept}</strong> siguen y conservan todo lo suyo</li>}
              <li><strong>{data.summary.created}</strong> nuevas</li>
              {!isLoad && <li><strong>{data.summary.removed}</strong> se borran (nadie las usa)</li>}
              {!isLoad && <li><strong>{data.summary.toDecide}</strong> salen y se usan</li>}
            </ul>

            {data.generationActive && (
              <Alert variant="warning" title="La IA está generando exámenes">
                Espera a que termine y vuelve a revisar: lo que está generando usa la taxonomía actual.
              </Alert>
            )}

            {data.challengeConflicts.length > 0 && (
              <Alert variant="danger" title="Faltan competencias que usan los desafíos">
                Los desafíos buscan su competencia por nombre. Agrégalas a la lista o cambia primero los desafíos (por PR).
                <ul className="taxonomy-replace__problems">
                  {data.challengeConflicts.map((conflict) => (
                    <li key={conflict.competency}><strong>{conflict.competency}</strong>: {conflict.titles.join(", ")}</li>
                  ))}
                </ul>
              </Alert>
            )}

            {!isLoad && (
              <div className="taxonomy-replace__changes">
                <ChangeBox title="Entran" items={data.created} label="+ Nueva" variant="success" />
                <ChangeBox title="Salen" items={[...data.removed, ...decisions]} label="− Sale" variant="danger" />
              </div>
            )}

            {decisions.length > 0 && (
              <section className="taxonomy-replace__decisions" aria-label="Habilidades que salen y se usan">
                <h4>Habilidades que salen y se usan</h4>
                <p className="taxonomy-replace__note">
                  Elige a cuál pasa lo suyo: sus cursos, las preguntas y los resultados de los exámenes, sus necesidades de
                  contenido, los cargos y los intereses. Elige solo una <strong>equivalente</strong>: las preguntas que escribió la IA
                  sobre la habilidad vieja contarán para la nueva. Si no hay equivalente, elige <strong>Sin reemplazo</strong>: se
                  quitan sus preguntas y respuestas, los exámenes se vuelven a calificar con lo que les queda (y se borran los que
                  se queden vacíos) y se borran sus necesidades.
                </p>
                <ul>
                  {decisions.map((decision) => (
                    <li key={decision.id} className="taxonomy-replace__decision">
                      <div>
                        <p className="taxonomy-replace__skill">{decision.skill}</p>
                        <p className="taxonomy-replace__meta">{decision.category} · {decision.subcategory}</p>
                        <p className="taxonomy-replace__meta">Se usa en: {usageText(decision.usage)}</p>
                      </div>
                      <Select
                        ariaLabel={`Qué pasa con ${decision.skill}`}
                        placeholder="Elegir…"
                        value={choiceOf(decision)}
                        onChange={(value) => setChoices((current) => ({ ...current, [decision.id]: value }))}
                        options={targetOptions}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {isLoad && <ChangeBox title="Entran" items={data.created} label="+ Nueva" variant="success" />}
            <ListDetails summary={`Siguen con otro nombre o en otro grupo (${data.kept.filter((item) => item.previous || item.moved).length})`}
              items={data.kept.filter((item) => item.previous || item.moved)}
              render={(item) => <li key={item.id}>{item.previous ? <>{item.previous} → {item.skill}</> : item.skill}{item.moved ? " (cambia de grupo)" : ""}</li>} />

            {data.canApply && (
              <p className="taxonomy-replace__note">
                {pending > 0
                  ? `Falta decidir ${plural(pending, "habilidad", "habilidades")}.`
                  : `Se aplica todo en un solo paso: si algo falla, no cambia nada.${dropped > 0 ? ` ${plural(dropped, "habilidad sale", "habilidades salen")} sin reemplazo.` : ""}${isLoad ? "" : " No se puede deshacer."}`}
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
    {confirming && (
      <ConfirmActionModal
        isOpen level={3} tone="danger" title="Reemplazar la taxonomía" confirmLabel="Reemplazar taxonomía" requireText="REEMPLAZAR"
        consequences={[
          `Entran ${plural(data.created.length, "habilidad", "habilidades")} y salen ${data.removed.length + decisions.length}.`,
          "Aplica a todas las empresas de inmediato.",
          dropped > 0 ? `${plural(dropped, "habilidad sale", "habilidades salen")} sin reemplazo.` : "Lo que usa una habilidad que sale pasa a la que elegiste.",
          "No se puede deshacer.",
        ]}
        onClose={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); apply(); }}
      />
    )}
    </>
  );
};

export default TaxonomyReplaceDialog;
