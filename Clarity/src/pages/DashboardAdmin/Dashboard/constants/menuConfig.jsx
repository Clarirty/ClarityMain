import React from "react";
import { 
  LayoutDashboard, 
  Users,
  FileText,
  HelpCircle,
  BookOpen,
  FlaskConical,
} from "lucide-react";

export const ADMIN_MENU = [
  { id: "dashboard", label: "Resumen", path: "/admin/dashboard", icon: <LayoutDashboard size={20} /> },
  { id: "info-empresa", label: "Empresa", path: "/admin/info-empresa", icon: <FileText size={20} /> },
  { id: "equipo", label: "Equipo", path: "/admin/equipo", icon: <Users size={20} /> },
  { id: "laboratorio", label: "Laboratorio", path: "/admin/laboratorio", icon: <FlaskConical size={20} /> },
  { id: "cursos", label: "Formación", path: "/admin/cursos", icon: <BookOpen size={20} /> },
  { id: "soporte", label: "Soporte", path: "/admin/soporte", icon: <HelpCircle size={20} /> },
];
