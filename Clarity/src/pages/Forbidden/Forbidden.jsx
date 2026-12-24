import React from "react";
import { ShieldAlert } from "lucide-react";
import { StatusPage } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";

/**
 * A dónde llega alguien logueado que entra a una URL de un rol que no es el
 * suyo (ver ProtectedRoute.jsx) — antes era un redirect silencioso a su
 * propio dashboard, sin explicarle qué pasó.
 */
const Forbidden = () => {
  const { user, logout } = useAuth();

  return (
    <StatusPage
      code="403"
      icon={<ShieldAlert size={26} />}
      title="No tienes acceso a esto"
      description="Tu cuenta no tiene permiso para ver esta sección."
      actionLabel="Ir a mi panel"
      actionTo={user?.route || "/login"}
      secondaryAction={user ? { label: "Cambiar de cuenta", onClick: logout } : undefined}
    />
  );
};

export default Forbidden;
