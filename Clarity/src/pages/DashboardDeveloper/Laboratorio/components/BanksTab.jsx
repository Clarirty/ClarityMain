import React, { useState } from "react";
import { CheckCircle2, Eye, FileText, Layers, ListChecks, LoaderCircle, PauseCircle, RefreshCw, Send, SlidersHorizontal, Sparkles, Trash2 } from "lucide-react";
import { ActionMenu, Badge, Button, DataTable, EmptyState, InlineEmpty, ProgressBar, SummaryCard, Tag } from "@/components/ui";
import { Alert, Skeleton } from "@/components/feedback";
import { Select, Switch } from "@/components/form";
import { plural } from "@/lib/plural";
import BankDetailPanel from "./BankDetailPanel";
import PositionSkillsDialog from "./PositionSkillsDialog";
import ReasonDialog from "./ReasonDialog";
import { DIALOGS, dialogText } from "../utils/bankDialogs";
import {
  CONTEXT_REASON, CONTEXT_SOURCE, JOB_ERROR, JOB_STATUS, PERSONALIZATION, POSITION_STATE,
  formatDateTime, formatTime, pendingPositionKeys, rowActions,
} from "../utils/bankLabels";
import "./BanksTab.css";

/** Qué se resume en cada tarjeta de arriba, según lo que respondió el servidor. */
function summaryOf(overview) {
  const { context, queue, autoPublish } = overview;
  return {
    context: context.used
      ? { value: CONTEXT_SOURCE[context.source] ?? "Contexto de la empresa", description: "Los exámenes se ambientan en su actividad, herramientas y brechas.", tone: "success" }
      : { value: "Sin contexto suficiente", description: `${CONTEXT_REASON[context.reason] ?? ""} Los exámenes se generan solo con el cargo; al completar su información podrás regenerarlos.`.trim(), tone: "warning" },
    queue: queue.failed > 0
      ? { value: plural(queue.failed, "trabajo falló", "trabajos fallaron"), description: queue.pending > 0 ? `${plural(queue.pending, "sigue pendiente", "siguen pendientes")}.` : "Reintenta desde la fila del cargo.", tone: "danger" }
      : queue.pending > 0
        ? { value: plural(queue.pending, "trabajo en marcha", "trabajos en marcha"), description: "Se actualiza sola mientras se genera.", tone: "accent" }
        : { value: "Sin trabajos pendientes", description: "La cola está al día.", tone: "neutral" },
    publish: autoPublish.enabled
      ? { value: "Activa", description: "Cada persona recibe su examen al confirmar su cargo.", tone: "success" }
      : { value: "Pausada", description: `${autoPublish.pausedReason ?? ""}${autoPublish.pausedBy ? ` — ${autoPublish.pausedBy}` : ""}`.trim(), tone: "warning" },
  };
}

/** Pestaña "Por cargo": la planta de una empresa con el estado del banco de cada cargo, la cola y la publicación automática. */
const BanksTab = ({ banks, companies, taxonomy = [] }) => {
  const [dialog, setDialog] = useState(null);
  const [skillsFor, setSkillsFor] = useState(null);
  const { overview, queue, detail } = banks;
  const company = companies.find(item => item.id === banks.companyId);
  const pendingKeys = pendingPositionKeys(overview);
  const jobs = (queue?.jobs ?? []).filter(job => job.status !== "succeeded" && job.status !== "cancelled");
  const summary = overview ? summaryOf(overview) : null;

  const closeDialog = () => setDialog(null);
  const confirmDialog = async reason => {
    const runners = {
      retire: () => banks.retire(dialog.bank.id, reason),
      regenerate: () => banks.regenerate(dialog.bank.id, reason),
      flag: () => banks.flag(dialog.question.id, reason),
      pause: () => banks.setAutoPublish(false, reason),
    };
    if (await runners[dialog.kind]()) closeDialog();
  };

  const toggleAutoPublish = enabled => (enabled ? banks.setAutoPublish(true) : setDialog({ kind: "pause" }));
  const companyOptions = companies.map(item => ({ value: item.id, label: item.name }));

  /** El botón principal de la fila y el menú con lo demás: así la columna de acciones nunca se apila ni cambia de ancho. */
  function renderActions(position) {
    const actions = rowActions(position);
    const { bank } = actions;
    const named = bank && { ...bank, positionName: position.name };
    // Una sola acción principal por estado; todo lo demás va al menú.
    const primaryKind = actions.generate ? "generate" : actions.retry ? "retry" : actions.view ? "view" : null;
    const primary = {
      generate: <Button size="sm" iconLeft={<Sparkles size={14} />} onClick={() => banks.generate([position.positionKey])} disabled={banks.busy}>Generar</Button>,
      retry: bank && <Button size="sm" iconLeft={<RefreshCw size={14} />} onClick={() => banks.regenerate(bank.id)} loading={banks.isBusy(`regenerate:${bank.id}`)} disabled={banks.busy}>Reintentar</Button>,
      view: bank && <Button variant="outline" size="sm" iconLeft={<Eye size={14} />} onClick={() => banks.openDetail(bank.id)}>Ver</Button>,
    }[primaryKind] ?? null;
    const items = [
      actions.view && primaryKind !== "view" && { label: "Ver banco", icon: <Eye size={16} />, onClick: () => banks.openDetail(bank.id) },
      { label: "Competencias", icon: <SlidersHorizontal size={16} />, onClick: () => setSkillsFor({ name: position.name, hasBank: Boolean(bank) }), disabled: banks.busy },
      actions.regenerate && { label: "Regenerar banco", icon: <RefreshCw size={16} />, onClick: () => setDialog({ kind: "regenerate", bank: named, name: position.name }), disabled: banks.busy },
      actions.retire && { label: "Retirar banco", icon: <Trash2 size={16} />, danger: true, onClick: () => setDialog({ kind: "retire", bank: named, name: position.name }), disabled: banks.busy },
    ];
    return (
      <div className="banks-row-actions">
        {primary}
        <ActionMenu items={items} ariaLabel={`Más acciones de ${position.name}`} />
      </div>
    );
  }

  return (
    <div className="banks-tab fade-in">
      <div className="banks-toolbar">
        <Select label="Empresa" options={companyOptions} value={banks.companyId} onChange={banks.setCompanyId} placeholder="Selecciona una empresa" />
        {overview && (pendingKeys.length > 0 ? (
          <Button variant="primary" iconLeft={<Sparkles size={16} />} onClick={banks.generatePending} disabled={banks.busy} loading={banks.isBusy("generate")}>
            Generar exámenes base ({pendingKeys.length})
          </Button>
        ) : (
          <span className={`banks-status${overview.queue.pending > 0 ? " banks-status--working" : ""}`}>
            {overview.queue.pending > 0 ? <LoaderCircle size={16} className="banks-status__spin" /> : <CheckCircle2 size={16} />}
            {overview.queue.pending > 0 ? "Generando…" : "Todos los cargos tienen su examen base"}
          </span>
        ))}
      </div>

      {!banks.companyId && (
        <EmptyState icon={<Layers size={40} />} title="Elige una empresa" description="Verás sus cargos, el estado del examen base de cada uno y podrás generarlos." />
      )}
      {banks.isLoading && <Skeleton height={220} />}
      {banks.error && <Alert variant="danger">{banks.error}</Alert>}

      {overview && (
        <>
          {overview.quota.pausedUntil && (
            <Alert variant="warning" icon={<PauseCircle size={18} />}>
              Gemini alcanzó su límite de uso. La cola se reanuda sola hacia las {formatTime(overview.quota.pausedUntil)}; no hace falta hacer nada.
            </Alert>
          )}

          <div className="banks-summary">
            <SummaryCard icon={<FileText size={20} />} label="Contexto de la empresa" {...summary.context} />
            <SummaryCard icon={<ListChecks size={20} />} label="Generación" {...summary.queue} />
            <SummaryCard
              icon={<Send size={20} />} label="Publicación automática" {...summary.publish}
              action={<Switch size="sm" checked={overview.autoPublish.enabled} onChange={event => toggleAutoPublish(event.target.checked)} disabled={banks.isBusy("auto-publish")} />}
            />
          </div>

          {overview.positions.length === 0 ? (
            <EmptyState icon={<Layers size={40} />} title="Esta empresa aún no tiene cargos" description="Sube la planta de personal de la empresa para ver sus cargos aquí." />
          ) : (
            <DataTable>
              <thead>
                <tr><th>Cargo</th><th>Banco</th><th className="banks-hide-sm">Personalización</th><th className="col-actions">Acciones</th></tr>
              </thead>
              <tbody>
                {overview.positions.map(position => {
                  const status = POSITION_STATE[position.state];
                  const { bank } = rowActions(position);
                  return (
                    <tr key={position.positionKey}>
                      <td>
                        <span className="banks-cell-title">{position.name}</span>
                        <span className="banks-cell-subtitle">{plural(position.people, "persona", "personas")}{position.delivered ? ` · ${plural(position.delivered, "examen entregado", "exámenes entregados")}` : ""}{position.waiting ? ` · ${position.waiting} esperando` : ""}</span>
                      </td>
                      <td>
                        <Badge variant={status.variant}>{status.label}</Badge>
                        {bank && (
                          <div className="banks-cell-progress">
                            <ProgressBar value={Math.round((bank.variants.ready / bank.variants.expected) * 100)} variant={position.state === "failed" ? "danger" : bank.variants.ready === bank.variants.expected ? "success" : "primary"} />
                            <span className="banks-cell-subtitle">{bank.variants.ready}/{bank.variants.expected} variantes</span>
                          </div>
                        )}
                      </td>
                      <td className="banks-hide-sm">{bank ? <Tag tone={PERSONALIZATION[bank.usesContext].tone}>{PERSONALIZATION[bank.usesContext].label}</Tag> : <span className="col-muted">—</span>}</td>
                      <td className="col-actions">{renderActions(position)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          )}

          <section className="banks-queue" aria-labelledby="banks-queue-title">
            <h3 id="banks-queue-title">Cola de generación</h3>
            {jobs.length === 0 ? <InlineEmpty>No hay trabajos en espera ni fallidos.</InlineEmpty> : (
              <DataTable>
                <thead><tr><th>Cargo</th><th>Variante</th><th>Estado</th><th>Intentos</th><th>Próximo intento</th></tr></thead>
                <tbody>
                  {jobs.map(job => (
                    <tr key={job.id}>
                      <td className="col-name">{job.positionName ?? "—"}</td>
                      <td className="col-muted">{job.variantNo ?? "—"}</td>
                      <td>
                        <Badge variant={JOB_STATUS[job.status]?.variant}>{JOB_STATUS[job.status]?.label ?? job.status}</Badge>
                        {job.errorCode && <span className="banks-queue__error">{JOB_ERROR[job.errorCode] ?? job.errorCode}</span>}
                      </td>
                      <td className="col-muted">{job.attempts}/{job.maxAttempts}</td>
                      <td className="col-muted">{["queued", "retrying", "waiting_quota"].includes(job.status) ? formatDateTime(job.nextAttemptAt) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
          </section>
        </>
      )}

      {banks.detailId && (
        <BankDetailPanel detail={detail} error={banks.detailError} isLoading={banks.isLoadingDetail} onClose={banks.closeDetail} onFlag={question => setDialog({ kind: "flag", question })} isBusy={banks.isBusy} />
      )}

      {skillsFor && (
        <PositionSkillsDialog
          positionName={skillsFor.name} hasBank={skillsFor.hasBank} taxonomy={taxonomy} isSaving={banks.isBusy(`skills:${skillsFor.name}`)}
          onSave={async skillIds => { if (await banks.saveSkills(skillsFor.name, skillIds)) setSkillsFor(null); }}
          onClose={() => setSkillsFor(null)}
        />
      )}

      {dialog && (
        <ReasonDialog
          {...DIALOGS[dialog.kind]}
          description={dialogText(dialog, company?.name ?? "la empresa")}
          isSubmitting={Boolean(dialog && banks.busy)}
          onConfirm={confirmDialog}
          onClose={closeDialog}
        />
      )}
    </div>
  );
};

export default BanksTab;
