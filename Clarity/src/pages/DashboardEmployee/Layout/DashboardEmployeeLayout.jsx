import React from "react";
import { SuspendedOutlet } from "@/components/feedback";
import { PanelShell } from "../../../components/layout";
import { EMPLOYEE_MENU } from "../Dashboard/constants/menuConfig";
import { useAuth } from "../../../auth/useAuth";
import { StreakProvider } from "@/features/streak/StreakProvider";
import StreakBadge from "@/features/streak/components/StreakBadge";

/**
 * DashboardEmployeeLayout — estructura del panel de usuario. La racha acompaña todo
 * el panel: la barra superior la muestra siempre.
 */
const DashboardEmployeeLayout = () => {
  const { user, isLoading, logout } = useAuth();
  if (isLoading) return null;

  return (
    <StreakProvider>
      <PanelShell panelId="employee" menuItems={EMPLOYEE_MENU} user={user} onLogout={logout} topbarAction={<StreakBadge />}>
        <SuspendedOutlet />
      </PanelShell>
    </StreakProvider>
  );
};

export default DashboardEmployeeLayout;
