import React from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button, EmptyState } from "@/components/ui";
import "./LoadError.css";

/** Una sección que no cargó: qué fue, por qué y «Reintentar». No es lo mismo que no tener datos. */
const LoadError = ({ title, description, onRetry }) => (
  <div className="load-error" role="alert">
    <EmptyState
      icon={<TriangleAlert size={24} />}
      title={title}
      description={description}
      action={onRetry && <Button variant="secondary" size="sm" iconLeft={<RotateCcw size={14} />} onClick={onRetry}>Reintentar</Button>}
    />
  </div>
);

export default LoadError;
