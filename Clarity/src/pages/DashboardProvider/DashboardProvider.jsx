import React, { useState } from "react";
import { SuspendedOutlet } from "@/components/feedback";
import { Sidebar, Navbar, otherPanelItems } from "../../components/layout";
import { PROVIDER_MENU, PROVIDER_TEAM_ITEM } from "./Dashboard/constants/menuConfig";
import { isProviderOwner } from "./providerRole";
import { useAuth } from "../../auth/useAuth";

import "@/components/layout/DashboardLayout.css";

/**
 * DashboardProvider — estructura (Navbar + Sidebar) del panel de proveedor,
 * la misma que el resto de paneles. Si la persona puede entrar a otros paneles, el menú los lista.
 */
const DashboardProvider = () => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const { user, isLoading, logout } = useAuth();

  if (isLoading) return null;

  // Solo el jefe de la corporación ve "Equipo".
  const menuItems = [
    ...PROVIDER_MENU,
    ...(isProviderOwner(user) ? [PROVIDER_TEAM_ITEM] : []),
    ...otherPanelItems(user, "provider"),
  ];

  return (
    <div className={`dashboard-layout ${isSidebarCollapsed ? "dashboard-layout--sidebar-closed" : ""}`}>
      <Navbar
        variant="dashboard"
        collapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((value) => !value)}
        onLogout={logout}
      />

      <div className="dashboard-main-container">
        <Sidebar
          menuItems={menuItems}
          userData={user}
          collapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((value) => !value)}
          onLogout={logout}
        />

        <div className="dashboard-main-content">
          <main className="dashboard-content">
            <SuspendedOutlet />
          </main>
        </div>
      </div>
    </div>
  );
};

export default DashboardProvider;
