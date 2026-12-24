import React from "react";
import { SuspendedOutlet } from "@/components/feedback";
import { PanelShell } from "../../components/layout";
import { PROVIDER_MENU, PROVIDER_TEAM_ITEM } from "./Dashboard/constants/menuConfig";
import { isProviderOwner } from "./providerRole";
import { useAuth } from "../../auth/useAuth";

/**
 * DashboardProvider — estructura del panel de proveedor, la misma que el resto de paneles.
 */
const DashboardProvider = () => {
  const { user, isLoading, logout } = useAuth();
  if (isLoading) return null;

  // Solo el jefe de la corporación ve "Equipo".
  const menuItems = [...PROVIDER_MENU, ...(isProviderOwner(user) ? [PROVIDER_TEAM_ITEM] : [])];

  return (
    <PanelShell panelId="provider" menuItems={menuItems} user={user} onLogout={logout}>
      <SuspendedOutlet />
    </PanelShell>
  );
};

export default DashboardProvider;
