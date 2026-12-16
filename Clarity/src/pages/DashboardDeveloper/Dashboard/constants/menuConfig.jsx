import React from "react";
import { 
  LayoutDashboard, 
  Users, 
  BookOpen, 
  Target,
  Ticket, 
  BarChart3, 
  Settings 
} from "lucide-react";

export const DEVELOPER_MENU = [
  { id: "dashboard", label: "Dashboard", path: "/developer/dashboard", icon: <LayoutDashboard size={20} /> },
  { id: "usuarios", label: "Usuarios", path: "/developer/usuarios", icon: <Users size={20} /> },
  { id: "cursos", label: "Cursos", path: "/developer/cursos", icon: <BookOpen size={20} /> },
  { id: "desafios", label: "Desafíos", path: "/developer/desafios", icon: <Target size={20} /> },
  { id: "tickets", label: "Tickets", path: "/developer/tickets", icon: <Ticket size={20} /> },
  { id: "laboratorio", label: "Laboratorio", path: "/developer/laboratorio", icon: <BarChart3 size={20} /> },
  { id: "settings", label: "Settings", path: "/developer/settings", icon: <Settings size={20} /> },
];
