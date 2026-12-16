import { createContext } from "react";

/**
 * Contexto de sesión. Separado de AuthContext.jsx para que ese archivo
 * exporte solo el componente `AuthProvider` y Fast Refresh siga funcionando.
 */
export const AuthContext = createContext(null);
