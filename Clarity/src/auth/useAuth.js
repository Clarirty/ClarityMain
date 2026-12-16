import { useContext } from "react";

import { AuthContext } from "./context";

/**
 * Acceso a la sesión actual.
 *
 * Vive en su propio archivo y no junto a `AuthProvider` porque Fast Refresh
 * de Vite solo funciona si un módulo exporta únicamente componentes: mezclar
 * el hook con el provider rompe el hot reload de todo el árbol.
 */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
