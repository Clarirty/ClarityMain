import React from "react";
import { useNavigate } from "react-router-dom";
import { SearchX } from "lucide-react";
import { StatusPage } from "@/components/feedback";

/** Ruta catch-all ("*" en App.jsx) — cualquier URL que no matchea nada. */
const NotFound = () => {
  const navigate = useNavigate();

  return (
    <StatusPage
      code="404"
      icon={<SearchX size={26} />}
      title="Página no encontrada"
      description="La dirección no existe o se movió de lugar."
      actionLabel="Ir al inicio"
      actionTo="/"
      secondaryAction={{ label: "Volver", onClick: () => navigate(-1) }}
    />
  );
};

export default NotFound;
