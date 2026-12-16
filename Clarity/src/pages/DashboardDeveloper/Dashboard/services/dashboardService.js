import { apiFetch } from "@/lib/apiClient";
/**
 * dashboardService.js — Capa de datos para el Dashboard de Desarrollador
 */

const API_URL = "/dashboard";

/**
 * Obtiene métricas operativas completas del sistema (tickets, cursos, usuarios).
 * Si la petición falla, lanza el error: la vista decide qué mostrar.
 */
export const getDeveloperMetrics = async () => {
  const response = await apiFetch(`${API_URL}/metrics`);
  if (!response.ok) throw new Error("Error al obtener métricas del dashboard");
  return response.json();
};
