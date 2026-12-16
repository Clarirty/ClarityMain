import React from "react";
import { BookOpen, LayoutDashboard, Users2 } from "lucide-react";

export const PROVIDER_MENU = [
  { id: "dashboard", label: "Dashboard", path: "/provider/dashboard", icon: <LayoutDashboard size={20} /> },
  { id: "cursos", label: "Mis cursos", path: "/provider/cursos", icon: <BookOpen size={20} /> },
];

/** Solo para el jefe de la corporación (la API también lo exige). */
export const PROVIDER_TEAM_ITEM = { id: "equipo", label: "Equipo", path: "/provider/equipo", icon: <Users2 size={20} /> };
