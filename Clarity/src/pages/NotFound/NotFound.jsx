import React from "react";
import { useNavigate } from "react-router-dom";
import { SearchX } from "lucide-react";
import { StatusPage } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";

/** Ruta catch-all ("*" en App.jsx) — cualquier URL que no matchea nada. */
const NotFound = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <StatusPage
      code="404"
      icon={<SearchX size={26} />}
      title="No encontramos esta página"
      description="El enlace puede estar incompleto o la página se movió."
      actionLabel={user?.route ? "Ir a mi panel" : "Ir al inicio"}
      actionTo={user?.route || "/"}
      secondaryAction={{ label: "Volver atrás", onClick: () => navigate(-1) }}
    />
  );
};

export default NotFound;
