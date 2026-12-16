import React from "react";
import { AlertTriangle, Ban, CheckCircle2, CircleDot, XCircle } from "lucide-react";
import { Badge, DataTable, InlineEmpty, PanelSection, Tag } from "@/components/ui";
import { plural } from "@/lib/plural";
import { JOB_ERROR, JOB_STATUS, RUN_OUTCOME, describeEvent, eventTone, formatDateTime, runPurpose } from "../utils/bankLabels";

const EVENT_ICON = { success: CheckCircle2, danger: XCircle, warning: AlertTriangle, neutral: Ban, info: CircleDot };

const DELIVERY_STATUS = { delivered: { label: "Sin abrir", variant: "neutral" }, opened: { label: "En curso", variant: "info" }, completed: { label: "Respondido", variant: "success" } };

/** A quién se le entregó un examen sacado de este banco (los reales, no una prueba): variante, fechas y resultado. */
export const BankDeliveries = ({ assignments }) => (
  <PanelSection title="Exámenes entregados">
    {assignments.length === 0 ? <InlineEmpty>Aún no se ha entregado ningún examen de este banco.</InlineEmpty> : (
      <DataTable>
        <thead><tr><th>Persona</th><th>Variante</th><th>Estado</th><th>Entregado</th><th>Abierto</th><th>Resultado</th></tr></thead>
        <tbody>
          {assignments.map(item => (
            <tr key={item.examId}>
              <td className="col-name">{item.personName}</td>
              <td className="col-muted">{item.variantNo != null ? `Variante ${item.variantNo}` : "—"}</td>
              <td><Badge variant={DELIVERY_STATUS[item.status]?.variant}>{DELIVERY_STATUS[item.status]?.label ?? item.status}</Badge></td>
              <td className="col-muted">{item.assignedAt ? formatDateTime(item.assignedAt) : "—"}</td>
              <td className="col-muted">{item.firstOpenedAt ? formatDateTime(item.firstOpenedAt) : "—"}</td>
              <td className="col-muted">{item.percentage != null ? `${item.percentage} %` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    )}
  </PanelSection>
);

/** Trabajos y llamadas a Gemini de un banco: qué se intentó, cuántas veces, con qué modelo y qué salió. */
export const BankGeneration = ({ jobs, runs }) => (
  <>
    <PanelSection title="Trabajos">
      {jobs.length === 0 ? <InlineEmpty>No hay trabajos registrados.</InlineEmpty> : (
        <DataTable>
          <thead><tr><th>Variante</th><th>Estado</th><th>Intentos</th><th>Detalle</th></tr></thead>
          <tbody>
            {jobs.map(job => (
              <tr key={job.id}>
                <td className="col-name">Variante {job.variantNo}</td>
                <td><Badge variant={JOB_STATUS[job.status]?.variant}>{JOB_STATUS[job.status]?.label ?? job.status}</Badge></td>
                <td className="col-muted">{job.attempts} de {job.maxAttempts}</td>
                <td className="col-muted">{job.errorCode ? JOB_ERROR[job.errorCode] ?? job.errorCode : "—"}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </PanelSection>

    <PanelSection title="Llamadas a Gemini">
      {runs.length === 0 ? <InlineEmpty>Todavía no hay llamadas registradas.</InlineEmpty> : (
        <DataTable>
          <thead><tr><th>Hora</th><th>Tipo</th><th>Resultado</th><th>Competencias</th><th>Modelo</th><th>Duración</th></tr></thead>
          <tbody>
            {runs.map(run => (
              <tr key={run.id}>
                <td className="col-muted">{formatDateTime(run.at)}</td>
                <td><Tag tone={runPurpose(run) === "Revisión" ? "info" : "neutral"}>{runPurpose(run)}</Tag></td>
                <td><Badge variant={run.outcome === "ok" ? "success" : "warning"}>{RUN_OUTCOME[run.outcome] ?? run.outcome}</Badge></td>
                <td className="col-muted">{run.accepted} de {run.requested}</td>
                <td className="col-muted">{run.model ?? "—"}</td>
                <td className="col-muted">{run.durationMs != null ? `${(run.durationMs / 1000).toFixed(1)} s` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </PanelSection>
  </>
);

/** Historial del banco en orden cronológico: lo primero que pasó, arriba. */
export const BankHistory = ({ events }) => {
  if (events.length === 0) return <InlineEmpty>Sin eventos.</InlineEmpty>;
  const ordered = [...events].sort((a, b) => a.id - b.id);
  return (
    <>
      <p className="bank-note">{plural(ordered.length, "evento", "eventos")}, del más antiguo al más reciente.</p>
      <ol className="bank-history">
        {ordered.map(event => {
          const tone = eventTone(event.action);
          const Icon = EVENT_ICON[tone];
          return (
            <li key={event.id} className={`bank-history__item bank-history__item--${tone}`}>
              <span className="bank-history__icon" aria-hidden="true"><Icon size={14} /></span>
              <div className="bank-history__content">
                <span className="bank-history__text">{describeEvent(event)}</span>
                <span className="bank-history__meta">
                  <time dateTime={event.at}>{formatDateTime(event.at)}</time>
                  {event.actorName ? ` · ${event.actorName}` : event.actorType === "system" ? " · Sistema" : ""}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
};
