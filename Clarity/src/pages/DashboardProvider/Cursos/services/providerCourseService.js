import { createCourseApi } from "@/features/courses/services/courseService";
import { apiFetch } from "@/lib/apiClient";

/** Mismo cliente que usa el Developer, apuntando a las rutas del proveedor (siempre filtradas por su corporación). */
export const providerCourseApi = createCourseApi("/provider/courses");

/** Categorías y habilidades (solo lectura) para clasificar sus cursos. */
export const getProviderTaxonomy = async () => {
  const response = await apiFetch("/provider/taxonomy");
  if (!response.ok) throw new Error("No pudimos consultar las habilidades.");
  return response.json();
};
