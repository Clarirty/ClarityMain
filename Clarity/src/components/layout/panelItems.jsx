import React from "react";
import { Code2, GraduationCap, Presentation, ShieldCheck } from "lucide-react";
import { canEnterEmployeePanel } from "@/auth/panelAccess";

/**
 * Paneles a los que una persona puede entrar. `canEnter` decide si le corresponde:
 * su panel principal por rol y los accesos extra (Admin que también se capacita,
 * jefe/profesor de un proveedor).
 */
const PANELS = [
  { id: "developer", label: "Panel de Clarity", path: "/developer/dashboard", icon: <Code2 size={20} />, canEnter: (user) => user?.role === "Developer" },
  { id: "admin", label: "Panel de administración", path: "/admin/dashboard", icon: <ShieldCheck size={20} />, canEnter: (user) => user?.role === "Admin" },
  { id: "employee", label: "Panel de usuario", path: "/employee/dashboard", icon: <GraduationCap size={20} />, canEnter: canEnterEmployeePanel },
  { id: "provider", label: "Panel de proveedor", path: "/provider/dashboard", icon: <Presentation size={20} />, canEnter: (user) => user?.role === "Provider" || Boolean(user?.providerAccess) },
];

/**
 * Ítems del menú lateral para cambiar de panel: los OTROS paneles que esta persona puede abrir
 * (el actual no aparece). Si solo tiene uno, no devuelve nada. Se agrupan bajo «Mis paneles».
 */
export const otherPanelItems = (user, currentPanelId) =>
  PANELS.filter((panel) => panel.id !== currentPanelId && panel.canEnter(user)).map((panel, index) => ({
    id: panel.id,
    label: panel.label,
    path: panel.path,
    icon: panel.icon,
    featured: true,
    ...(index === 0 ? { section: "Mis paneles" } : {}),
  }));
