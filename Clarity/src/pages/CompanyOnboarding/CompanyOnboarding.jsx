import React from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";
import { useInFlight } from "@/hooks/useInFlight";
import ContextWizard from "../CompanyContext/components/ContextWizard/ContextWizard";
import { saveMyCompanyContext } from "../CompanyContext/services/companyContextService";

/**
 * Cuestionario obligatorio para el responsable (Admin) de una empresa, la
 * primera vez que entra, después de confirmar su nombre. Lo dispara
 * `ProtectedRoute` mientras `user.companyContextCompleted === false`. Las
 * respuestas alimentan la creación de cursos y evaluaciones de la empresa.
 */
const CompanyOnboarding = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, refresh } = useAuth();
  const { run, busy: isSubmitting } = useInFlight();

  const handleSubmit = (payload) => run(async () => {
    try {
      await saveMyCompanyContext(payload);
      const identity = await refresh();
      toast.success("Información guardada. ¡Gracias!");
      navigate(identity?.route || "/", { replace: true });
    } catch (err) {
      toast.error(err.message || "No pudimos guardar la información. Inténtalo nuevamente.");
    }
  }, "submit");

  return <ContextWizard companyName={user?.company} onSubmit={handleSubmit} isSubmitting={isSubmitting} />;
};

export default CompanyOnboarding;
