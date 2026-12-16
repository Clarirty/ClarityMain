import React from "react";
import { Lock } from "lucide-react";
import { StatusPage } from "@/components/feedback";
import { useAuth } from "@/auth/useAuth";

const COPY = {
  suspended: {
    title: "Tu acceso fue suspendido",
    description: "El administrador de tu empresa suspendió tu acceso a la plataforma. Contáctalo para resolverlo.",
  },
  company_inactive: {
    title: "Tu empresa no tiene acceso activo",
    description: "El acceso de tu empresa a la plataforma está inactivo en este momento. Contacta a Clarity para resolverlo.",
  },
};

/**
 * A dónde llega alguien cuya cuenta sigue autenticada contra WorkOS pero
 * quedó bloqueada del lado del negocio: lo suspendieron de su empresa
 * (deactivateMembership) o la empresa entera quedó inactiva
 * (setCompanyStatus) — ver accountStatus en identityService.js. No hay nada
 * que hacer acá salvo cerrar sesión; la resolución pasa por fuera del
 * sistema (que el admin lo reactive).
 */
const AccountSuspended = () => {
  const { user, logout } = useAuth();
  const copy = COPY[user?.accountStatus] ?? COPY.suspended;

  return (
    <StatusPage
      code="403"
      icon={<Lock size={26} />}
      title={copy.title}
      description={copy.description}
      actionLabel="Cerrar sesión"
      onAction={logout}
    />
  );
};

export default AccountSuspended;
