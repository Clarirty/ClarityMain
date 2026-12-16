import React, { useState } from "react";
import { SuspendedOutlet } from "@/components/feedback";
import { Sidebar, Navbar, otherPanelItems } from "../../../components/layout";
import { EMPLOYEE_MENU } from "../Dashboard/constants/menuConfig";
import { useAuth } from "../../../auth/useAuth";
import { StreakProvider } from "@/features/streak/StreakProvider";
import StreakBadge from "@/features/streak/components/StreakBadge";
import "@/components/layout/DashboardLayout.css"; // Reuse developer layout styles

/**
 * DashboardEmployeeLayout — Componente orquestador del módulo de Empleados.
 * Define la estructura global (Navbar + Sidebar) específica para los 
 * estudiantes/empleados y renderiza las vistas secundarias.
 */
const DashboardEmployeeLayout = () => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  // El usuario sale de la sesión del servidor. Los listeners de `storage` y
  // `focus` que había acá existían para releer localStorage cuando cambiaba
  // en otra pestaña; con una cookie httpOnly compartida entre pestañas ya no
  // hacen falta.
  const { user, isLoading, logout } = useAuth();

  if (isLoading) return null;

  // La racha (las llamitas) acompaña todo el panel de usuario: el menú superior la muestra siempre.
  return (
    <StreakProvider>
    <div className={`dashboard-layout ${isSidebarCollapsed ? "dashboard-layout--sidebar-closed" : ""}`}>
      <Navbar
        variant="dashboard"
        collapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((value) => !value)}
        onLogout={logout}
        dashboardAction={<StreakBadge />}
      />

      <div className="dashboard-main-container">
        <Sidebar
          menuItems={[
            ...EMPLOYEE_MENU,
            ...otherPanelItems(user, "employee"),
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
    </StreakProvider>
  );
};

export default DashboardEmployeeLayout;
