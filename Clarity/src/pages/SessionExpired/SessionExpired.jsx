import React from "react";
import { Clock } from "lucide-react";
import { StatusPage } from "@/components/feedback";

/**
 * A dónde llega alguien que tenía sesión y dejó de tenerla (cookie vencida,
 * o le revocaron el acceso) — distinto de "nunca inició sesión", que sigue
 * yendo directo a /login sin este paso intermedio (ver ProtectedRoute.jsx).
 */
const SessionExpired = () => (
  <StatusPage
    code="401"
    icon={<Clock size={26} />}
    title="Tu sesión expiró"
    description="Por seguridad, tienes que iniciar sesión de nuevo para continuar."
    actionLabel="Iniciar sesión"
    actionTo="/login"
  />
);

export default SessionExpired;
