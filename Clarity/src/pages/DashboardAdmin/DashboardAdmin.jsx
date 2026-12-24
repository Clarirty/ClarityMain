import React from "react";
import { SuspendedOutlet } from "@/components/feedback";
import { PanelShell } from "../../components/layout";
import { ADMIN_MENU } from "./Dashboard/constants/menuConfig";
import { useAuth } from "../../auth/useAuth";

/**
 * DashboardAdmin — estructura del panel de administración de una empresa
 * (menú lateral + barra superior) que renderiza la sección activa mediante Outlet.
 */
const DashboardAdmin = () => {
  const { user, isLoading, logout } = useAuth();
  if (isLoading) return null;

  return (
    <PanelShell panelId="admin" menuItems={ADMIN_MENU} user={user} onLogout={logout}>
      <SuspendedOutlet />
    </PanelShell>
  );
};

export default DashboardAdmin;
