import React, { useState } from "react";
import { Badge, Button, DescriptionList, InlineEmpty, PanelSection, SlideOver, Tabs, Tag } from "@/components/ui";
import { Alert, Skeleton } from "@/components/feedback";
import { plural } from "@/lib/plural";
import { RefreshCw, Trash2 } from "lucide-react";
import BankQuestions from "./BankQuestions";
import { BankDeliveries, BankGeneration, BankHistory } from "./BankTrace";
import { BANK_STATUS, CONTEXT_SOURCE, ORIGIN, PERSONALIZATION, briefRows, formatDateTime } from "../utils/bankLabels";

// Lo que la empresa respondió, como una lista; las herramientas, que son nombres cortos, como etiquetas.
const BriefValue = ({ row }) => (row.label === "Herramientas"
  ? <span className="bank-tags">{row.items.map(item => <Tag key={item}>{item}</Tag>)}</span>
  : <ul className="bank-bullets">{row.items.map(item => <li key={item}>{item}</li>)}</ul>);

const Summary = ({ detail }) => {
  const rows = briefRows(detail.context?.brief);
  const { origin } = detail;
  return (
    <>
      <DescriptionList columns={2} items={[
        { label: "Personalización", value: PERSONALIZATION[Boolean(detail.context)].label },
        { label: "Pedido por", value: origin.createdBy ?? "Sistema" },
        { label: "Cómo", value: ORIGIN[origin.requestedVia] ?? origin.requestedVia },
        { label: "Creado", value: formatDateTime(origin.createdAt) },
        { label: "Listo", value: origin.readyAt ? formatDateTime(origin.readyAt) : null },
        { label: "Retirado", wide: true, value: origin.retiredAt ? `${formatDateTime(origin.retiredAt)}${origin.retiredBy ? ` por ${origin.retiredBy}` : ""}${origin.retiredReason ? ` — ${origin.retiredReason}` : ""}` : null },
      ]} />

      <PanelSection title={`Competencias evaluadas (${detail.skills.length})`}>
        {detail.skills.length === 0 ? <InlineEmpty>Aún sin definir.</InlineEmpty> : <span className="bank-tags">{detail.skills.map(skill => <Tag key={skill.id}>{skill.name}</Tag>)}</span>}
      </PanelSection>

      <PanelSection title="Contexto de la empresa usado">
        {detail.context ? (
          <>
            <p className="bank-note">{CONTEXT_SOURCE[detail.context.source] ?? detail.context.source} · huella <code>{detail.context.hash.slice(0, 8)}</code> · {formatDateTime(detail.context.createdAt)}</p>
            <DescriptionList items={rows.map(row => ({ label: row.label, value: <BriefValue row={row} /> }))} />
          </>
        ) : (
          <InlineEmpty>Se generó solo con el cargo: la empresa no tenía contexto suficiente. Cuando lo complete, regénéralo para ambientarlo.</InlineEmpty>
        )}
      </PanelSection>
    </>
  );
};

/**
 * Detalle de un banco en un panel con pestañas fijas: Resumen (origen y contexto), Preguntas (para revisarlas), Generación
 * (trabajos y llamadas a Gemini) e Historial. Es la trazabilidad de la sección 8 del diseño; solo la ve el equipo de Clarity.
 */
const BankDetailPanel = ({ detail, error, isLoading, onClose, onFlag, onRetire, onRegenerate, isBusy }) => {
  const [tab, setTab] = useState("resumen");
  const questionCount = detail?.variants.reduce((total, variant) => total + variant.questions.length, 0) ?? 0;
  const flaggedCount = detail?.variants.reduce((total, variant) => total + variant.questions.filter(question => question.flagged).length, 0) ?? 0;

  const tabs = [
    { id: "resumen", label: "Resumen" },
    { id: "preguntas", label: "Preguntas", count: questionCount },
    { id: "entregados", label: "Entregados", count: detail?.assignments?.length },
    { id: "generacion", label: "Generación", count: detail?.runs.length },
    { id: "historial", label: "Historial", count: detail?.events.length },
  ];

  const canRetire = detail?.status === "ready";
  const canRegenerate = detail && ["ready", "failed"].includes(detail.status);
  const footer = detail && (
    <>
      {canRetire && <Button variant="ghost" iconLeft={<Trash2 size={16} />} onClick={onRetire}>Retirar banco</Button>}
      {canRegenerate && <Button variant="secondary" iconLeft={<RefreshCw size={16} />} onClick={onRegenerate}>Regenerar</Button>}
      <Button variant="secondary" onClick={onClose}>Cerrar</Button>
    </>
  );

  return (
    <SlideOver
      isOpen onClose={onClose} size="xl" footer={footer}
      title={detail ? detail.positionName : "Banco de preguntas"}
      badge={detail ? <Badge variant={BANK_STATUS[detail.status]?.variant}>{BANK_STATUS[detail.status]?.label ?? detail.status}</Badge> : null}
      description={detail ? `Banco de preguntas · ${plural(detail.variants.length, "variante", "variantes")}${flaggedCount ? ` · ${plural(flaggedCount, "pregunta marcada", "preguntas marcadas")}` : ""}` : undefined}
      toolbar={detail ? <Tabs variant="line" ariaLabel="Secciones del banco" tabs={tabs} activeTab={tab} onChange={setTab} /> : null}
    >
      {isLoading && <Skeleton height={160} />}
      {error && <Alert variant="danger">{error}</Alert>}
      {detail && tab === "resumen" && detail.status === "failed" && <Alert variant="danger" title="La generación falló">No se entrega a nadie. Usa «Regenerar» para intentarlo de nuevo.</Alert>}
      {detail && tab === "resumen" && <Summary detail={detail} />}
      {detail && tab === "preguntas" && <BankQuestions variants={detail.variants} onFlag={onFlag} isBusy={isBusy} />}
      {detail && tab === "entregados" && <BankDeliveries assignments={detail.assignments ?? []} />}
      {detail && tab === "generacion" && <BankGeneration jobs={detail.jobs} runs={detail.runs} />}
      {detail && tab === "historial" && <BankHistory events={detail.events} />}
    </SlideOver>
  );
};

export default BankDetailPanel;
