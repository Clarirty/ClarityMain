import React, { useCallback } from "react";
import { FileText } from "lucide-react";
import { InlineEmpty, PanelSection } from "@/components/ui";
import { Spinner } from "@/components/feedback";
import ContextSummary from "../../../../CompanyContext/components/ContextSummary/ContextSummary";
import { useCompanyContext } from "../../../../CompanyContext/hooks/useCompanyContext";
import { getCompanyContextAsDeveloper } from "../../../../CompanyContext/services/companyContextService";

/**
 * Información de la empresa (cuestionario del responsable) dentro del panel
 * de detalle de una empresa — solo lectura para el equipo de Clarity. La
 * edita la propia empresa desde su dashboard.
 */
const CompanyContextCard = ({ organizationId }) => {
  const fetcher = useCallback(() => getCompanyContextAsDeveloper(organizationId), [organizationId]);
  const { context, error } = useCompanyContext(fetcher);

  return (
    <PanelSection title="Información de la empresa">
      {context === undefined ? (
        <Spinner />
      ) : context === null || error ? (
        <InlineEmpty icon={<FileText size={14} />}>El responsable todavía no completó el cuestionario.</InlineEmpty>
      ) : (
        <ContextSummary context={context} showSource />
      )}
    </PanelSection>
  );
};

export default CompanyContextCard;
