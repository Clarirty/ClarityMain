import React from "react";
import CursosManagement from "@/features/courses/CursosManagement";
import { getProviderTaxonomy, providerCourseApi } from "./services/providerCourseService";

/**
 * Mis cursos (panel de proveedor): el mismo módulo de cursos del Developer,
 * con las rutas del proveedor y estado de revisión en vez de publicación.
 */
const MisCursosProveedor = () => (
  <CursosManagement api={providerCourseApi} loadTaxonomy={getProviderTaxonomy} reviewMode />
);

export default MisCursosProveedor;
