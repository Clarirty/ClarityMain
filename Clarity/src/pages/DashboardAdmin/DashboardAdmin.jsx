import React, { useState } from "react";
import { SuspendedOutlet } from "@/components/feedback";
import { Sidebar, Navbar, otherPanelItems } from "../../components/layout";

// Importación de constantes (Desde el módulo Dashboard de Admin)
import { ADMIN_MENU } from "./Dashboard/constants/menuConfig";
import { useAuth } from "../../auth/useAuth";

import "@/components/layout/DashboardLayout.css";

/**
 * DashboardAdmin — Componente orquestador del módulo de Administración.
 * Define la estructura global (Navbar + Sidebar) específica para los 
 * administradores de empresas y renderiza las vistas secundarias.
 */
const DashboardAdmin = () => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  // Usuario y logout reales, desde la sesión verificada por el servidor.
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
          menuItems={[
            ...ADMIN_MENU,
            ...otherPanelItems(user, "admin"),
          ]}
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

export default DashboardAdmin;
