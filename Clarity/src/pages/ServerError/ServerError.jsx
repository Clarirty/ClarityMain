import React from "react";
import { AlertTriangle } from "lucide-react";
import { StatusPage } from "@/components/feedback";

/**
 * Última red: la usa el ErrorBoundary de main.jsx cuando algo revienta al
 * renderizar (excepción no controlada en un componente), y también la ruta
 * "/error" para cuando conviene navegar acá explícitamente en vez de
 * capturar una excepción de React.
 */
const ServerError = () => (
  <StatusPage
    code="500"
    icon={<AlertTriangle size={26} />}
    title="Algo salió mal"
    description="Hubo un error inesperado. Prueba recargando la página en un momento."
    actionLabel="Recargar"
    onAction={() => window.location.reload()}
  />
);

export default ServerError;
