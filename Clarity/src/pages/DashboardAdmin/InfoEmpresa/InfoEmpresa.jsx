import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { SectionHeader } from "../../../components/layout";
import { Button, Card } from "@/components/ui";
import { Pencil } from "lucide-react";
import { Alert, useToast } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";
import CompanyHeader from "../../CompanyContext/components/CompanyHeader/CompanyHeader";
import ContextForm from "../../CompanyContext/components/ContextForm/ContextForm";
import CompanyProfileView from "../../CompanyContext/components/CompanyProfileView/CompanyProfileView";
import { formatDate } from "@/lib/formatDate";
import { useCompanyContext } from "../../CompanyContext/hooks/useCompanyContext";
import { getMyCompanyContext, saveCompanyDetails, saveMyCompanyContext } from "../../CompanyContext/services/companyContextService";
import "./InfoEmpresa.css";
import { useInFlight } from "@/hooks/useInFlight";
import CompanyLearningSettings from "./CompanyLearningSettings";

/**
 * "Información de la empresa": lo que el responsable respondió en el
 * cuestionario inicial, en su versión final (la que usan los cursos), con el
 * texto original a un clic. Se puede editar en cualquier momento.
 */
const InfoEmpresa = () => {
  const toast = useToast();
  const { user } = useAuth();
  const real = useCompanyContext(getMyCompanyContext);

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

  // Mientras carga también se muestra la pantalla de lectura, con skeleton en lo que depende de los datos.
  const isViewing = context !== null && !isEditing && !error;
  const isLoaded = Boolean(context);

  return (
    <div className="info-empresa">
      {isViewing ? (
        <>
        <SectionHeader
          title="Empresa"
          subtitle="Perfil, contexto y reglas de aprendizaje"
          actions={!isDemo && isLoaded ? <Button variant="outline" iconLeft={<Pencil size={16} />} onClick={() => setIsEditing(true)}>Editar contexto</Button> : null}
        />
        <CompanyHeader
          context={context}
          name={user?.company ?? "Tu empresa"}
          responsible={user?.full_name}
          email={user?.email}
          onSaveDetail={saveDetail}
        />
        </>
      ) : (
        <SectionHeader
          badge="Empresa"
          title={user?.company ?? "Tu empresa"}
          subtitle={isEditing ? "Revisa tus respuestas y completa lo que falte" : undefined}
        />
      )}

      {error ? (
        <Alert variant="danger">{error}</Alert>
      ) : context === null ? (
        <Alert variant="info">Todavía no hay información registrada para esta empresa.</Alert>
      ) : isEditing ? (
        <Card className="info-empresa__form">
          <ContextForm
            initialData={context}
            submitLabel="Guardar cambios"
            onSubmit={handleSave}
            onCancel={() => setIsEditing(false)}
            isSubmitting={isSaving}
          />
        </Card>
      ) : (
        <CompanyProfileView context={context} />
      )}

      <CompanyLearningSettings />

      {isViewing && isLoaded && (
        <p className="info-empresa__dates">
          {context.completedAt && <span>Registrada el {formatDate(context.completedAt)}</span>}
          {context.updatedAt && <span>Última actualización: {formatDate(context.updatedAt)}</span>}
        </p>
      )}
    </div>
  );
};

export default InfoEmpresa;
