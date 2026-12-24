import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Building2, Pencil, TriangleAlert } from "lucide-react";
import { Avatar, Button, EmptyState } from "@/components/ui";
import { LoadError, RowsSkeleton, useToast } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";
import { CONTEXT_QUESTIONS } from "@/features/companyContext/questions";
import ContextForm from "../../CompanyContext/components/ContextForm/ContextForm";
import { formatDate } from "@/lib/formatDate";
import { useCompanyContext } from "../../CompanyContext/hooks/useCompanyContext";
import { getMyCompanyContext, saveCompanyDetails, saveMyCompanyContext } from "../../CompanyContext/services/companyContextService";
import { useInFlight } from "@/hooks/useInFlight";
import CompanyLearningSettings from "./CompanyLearningSettings";
import CompanyDetails from "./CompanyDetails";
import ContextAnswers from "./ContextAnswers";
import CompanyPositions from "./CompanyPositions";
import { useCompanyStructure } from "./useCompanyStructure";
import "./InfoEmpresa.css";

function Notice({ title, description, action, onAction }) {
  return (
    <div className="company-notice">
      <TriangleAlert size={16} aria-hidden="true" />
      <p><strong>{title}</strong>{description}</p>
      <Button variant="secondary" size="sm" onClick={onAction}>{action}</Button>
    </div>
  );
}

/**
 * "Empresa": datos generales, reglas de aprendizaje, lo que la empresa respondió
 * sobre su contexto (lo que usan los cursos) y sus cargos. El contexto se puede
 * editar en cualquier momento.
 */
const InfoEmpresa = () => {
  const toast = useToast();
  const { user } = useAuth();
  const real = useCompanyContext(getMyCompanyContext);
  const structure = useCompanyStructure();

  // Solo en desarrollo: `?demo=1` muestra el panel lleno con datos de ejemplo (no toca la base).
  const { search } = useLocation();
  const isDemo = import.meta.env.DEV && new URLSearchParams(search).get("demo") === "1";
  const [demoContext, setDemoContext] = useState(null);
  useEffect(() => {
    if (isDemo) import("../../CompanyContext/constants/demoContext").then((module) => setDemoContext(module.DEMO_CONTEXT));
  }, [isDemo]);
  const { context, error, reload } = isDemo ? { context: demoContext ?? undefined, error: null, reload: () => {} } : real;

  const [isEditing, setIsEditing] = useState(false);
  const { run: lock, busy: isSaving } = useInFlight();

  const handleSave = (payload) => {
    return lock(async () => {
      try {
        await saveMyCompanyContext(payload);
        toast.success("Información actualizada.");
        setIsEditing(false);
        reload();
      } catch (err) {
        toast.error(err.message || "No pudimos guardar los cambios.");
      }
    }, "submit");
  };

  // Agrega o cambia un dato que la empresa confirma a mano (sector y ubicación).
  const saveDetail = async (key, value) => {
    if (isDemo) {
      setDemoContext((current) => ({ ...current, details: { ...current.details, [key]: value || undefined } }));
      return;
    }
    await saveCompanyDetails({ [key]: value });
    toast.success("Dato guardado.");
    reload();
  };

  const name = user?.company ?? "Tu empresa";

  if (isEditing) {
    return (
      <div className="info-empresa">
        <header className="company-header-row">
          <div><h1>Contexto de la empresa</h1><p>{CONTEXT_QUESTIONS.length} preguntas en tres pasos.</p></div>
        </header>
        <ContextForm initialData={context} submitLabel="Guardar contexto" onSubmit={handleSave} onCancel={() => setIsEditing(false)} isSubmitting={isSaving} />
      </div>
    );
  }

  const loaded = Boolean(context);
  const missing = loaded ? CONTEXT_QUESTIONS.filter((question) => !context.answers?.[question.key]?.final).length : 0;
  const city = context?.details?.location;
  const count = (value) => (value === null || value === undefined ? "—" : value);
  const facts = [
    ["Personas", context?.overview?.members ?? structure.members?.length],
    ["Cargos", structure.positions?.length ?? context?.overview?.positions],
    ["Grupos", structure.groups?.length],
    ["Invitaciones pendientes", context?.overview?.pendingInvitations],
  ];

  return (
    <div className="info-empresa">
      {structure.error && loaded && <Notice title="No pudimos cargar los cargos y grupos" description="El perfil y el contexto sí están al día." action="Reintentar" onAction={structure.retry} />}

      <header className="company-header-row">
        <div><h1>Empresa</h1><p>{context === null ? name : "Perfil, contexto y reglas de aprendizaje"}</p></div>
        {!isDemo && loaded && <Button variant="secondary" iconLeft={<Pencil size={14} />} onClick={() => setIsEditing(true)}>Editar contexto</Button>}
      </header>

      {error ? (
        <LoadError title="No pudimos cargar la información de tu empresa" description={error} onRetry={reload} />
      ) : context === undefined ? (
        <RowsSkeleton label="Cargando la información de tu empresa…" rows={8} />
      ) : context === null ? (
        <div className="company-box">
          <EmptyState icon={<Building2 size={24} />} title="Completa el perfil de tu empresa" description={`Faltan las ${CONTEXT_QUESTIONS.length} preguntas de contexto.`} action={<Button onClick={() => setIsEditing(true)}>Empezar</Button>} />
        </div>
      ) : (
        <>
          <div className="company-box company-identity">
            <Avatar name={name} size="lg" />
            <div>
              <strong>{name}</strong>
              <span>{[context.details?.industry, city, context.completedAt && `registrada el ${formatDate(context.completedAt)}`].filter(Boolean).join(" · ") || "Completa el sector y la ubicación en «Datos generales»."}</span>
            </div>
          </div>

          <dl className="company-kpis">
            {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{count(value)}</dd></div>)}
          </dl>

          {missing > 0 && !isDemo && <Notice title={`Completa lo que falte: ${missing} ${missing === 1 ? "pregunta sin responder" : "preguntas sin responder"}`} description="Con más contexto, los diagnósticos se parecen más al trabajo real." action="Completar" onAction={() => setIsEditing(true)} />}

          <div className="company-columns">
            <CompanyDetails context={context} responsible={user?.full_name} email={user?.email} onSaveDetail={saveDetail} />
            <CompanyLearningSettings />
          </div>

          <ContextAnswers answers={context.answers} />

          {structure.positions && <CompanyPositions positions={structure.positions} members={structure.members} />}

          {context.updatedAt && <p className="company-dates">Última actualización: {formatDate(context.updatedAt)}</p>}
        </>
      )}
    </div>
  );
};

export default InfoEmpresa;
