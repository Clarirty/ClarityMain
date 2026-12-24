import React from "react";
import { SuspendedOutlet } from "@/components/feedback";
import { PanelShell } from "../../components/layout";
import { DEVELOPER_MENU } from "./Dashboard/constants/menuConfig";
import { useAuth } from "../../auth/useAuth";

/**
 * DashboardDeveloper — estructura del panel de Clarity (menú lateral + barra superior)
 * que renderiza la sección activa mediante Outlet.
 */
const DashboardDeveloper = () => {
  const { user, isLoading, logout } = useAuth();
  if (isLoading) return null;

  return (
    <PanelShell panelId="developer" menuItems={DEVELOPER_MENU} user={user} onLogout={logout}>
      <SuspendedOutlet />
    </PanelShell>
  );
};

export default DashboardDeveloper;
