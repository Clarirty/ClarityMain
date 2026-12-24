import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import CursosManagement from "@/features/courses/CursosManagement";
import { getProviderTaxonomy, providerCourseApi } from "./services/providerCourseService";

/**
 * Mis cursos (panel de proveedor): el mismo módulo de cursos del Developer,
 * con las rutas del proveedor y estado de revisión en vez de publicación.
 */
const MisCursosProveedor = () => {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  return (
    <CursosManagement
      api={providerCourseApi}
      loadTaxonomy={getProviderTaxonomy}
      reviewMode
      wizardRequest={state?.wizard}
      // Se olvida al usarlo: recargar o volver no debe reabrir el asistente.
      onWizardRequestHandled={() => navigate(pathname, { replace: true, state: null })}
    />
  );
};

export default MisCursosProveedor;
