import React from "react";
import { Code2, GraduationCap, Presentation, ShieldCheck } from "lucide-react";
import { canEnterEmployeePanel } from "@/auth/panelAccess";

/**
 * Paneles a los que una persona puede entrar. `canEnter` decide si le corresponde:
 * su panel principal por rol y los accesos extra (Admin que también se capacita,
 * jefe/profesor de un proveedor). `shortLabel` titula el menú del panel.
 */
const PANELS = [
  { id: "developer", label: "Panel de Clarity", shortLabel: "Clarity", path: "/developer/dashboard", icon: <Code2 size={18} />, canEnter: (user) => user?.role === "Developer" },
  { id: "admin", label: "Panel de administración", shortLabel: "Administración", path: "/admin/dashboard", icon: <ShieldCheck size={18} />, canEnter: (user) => user?.role === "Admin" },
  { id: "employee", label: "Panel de usuario", shortLabel: "Usuario", path: "/employee/dashboard", icon: <GraduationCap size={18} />, canEnter: canEnterEmployeePanel },
  { id: "provider", label: "Panel de proveedor", shortLabel: "Proveedor", path: "/provider/dashboard", icon: <Presentation size={18} />, canEnter: (user) => user?.role === "Provider" || Boolean(user?.providerAccess) },
];

/** Nombre y ruta de un panel por su id (para el título del menú y las migas). */
export const getPanel = (panelId) => PANELS.find((panel) => panel.id === panelId);

/**
 * «Mis paneles»: todos los paneles que esta persona puede abrir, con el actual marcado
 * (`current: true`) para resaltarlo. Si solo tiene uno, no devuelve nada: no hay a dónde cambiar.
 */
export const panelMenuItems = (user, currentPanelId) => {
  const panels = PANELS.filter((panel) => panel.id === currentPanelId || panel.canEnter(user));
  if (panels.length < 2) return [];
  return panels.map((panel) => ({
    id: panel.id,
    label: panel.label,
    path: panel.path,
    icon: panel.icon,
    current: panel.id === currentPanelId,
  }));
};
