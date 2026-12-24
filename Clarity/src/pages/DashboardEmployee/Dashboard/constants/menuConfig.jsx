import React from "react";
import {
  LayoutDashboard,
  BookOpen,
  ClipboardCheck,
  LineChart,
  Zap,
} from "lucide-react";

export const EMPLOYEE_MENU = [
  { id: "dashboard", label: "Dashboard", path: "/employee/dashboard", icon: <LayoutDashboard size={20} /> },
  { id: "cursos", label: "Cursos", path: "/employee/cursos", icon: <BookOpen size={20} /> },
  { id: "desafios", label: "Desafíos", path: "/employee/desafios", icon: <Zap size={20} /> },
  { id: "evaluaciones", label: "Evaluaciones", path: "/employee/evaluaciones", icon: <ClipboardCheck size={20} /> },
  { id: "rendimiento", label: "Rendimiento", path: "/employee/rendimiento", icon: <LineChart size={20} /> },
];
