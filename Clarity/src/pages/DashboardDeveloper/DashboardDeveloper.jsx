import React, { useState } from "react";
import { SuspendedOutlet } from "@/components/feedback";
import { Sidebar, Navbar, otherPanelItems } from "../../components/layout";

// Importación de constantes (Desde el módulo Dashboard)
import { DEVELOPER_MENU } from "./Dashboard/constants/menuConfig";
import { useAuth } from "../../auth/useAuth";

import "@/components/layout/DashboardLayout.css";

/**
 * DashboardDeveloper
 * Componente base que define la estructura (Navbar + Sidebar)
 * y renderiza el contenido dinámico mediante Outlet.
 */
const DashboardDeveloper = () => {
  // Colapso explícito por botón (ver Sidebar.jsx), no por hover.
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  // El usuario sale de la sesión verificada por el servidor. Antes salía de
  // `getCurrentUser()`, que devolvía "Developer Principal" fijo: el sidebar
  // mostraba el mismo nombre para cualquiera que entrara.
  const { user, isLoading, logout } = useAuth();

  if (isLoading) return null;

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
          menuItems={[...DEVELOPER_MENU, ...otherPanelItems(user, "developer")]}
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

export default DashboardDeveloper;
