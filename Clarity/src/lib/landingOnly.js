/**
 * Sitio solo con la landing y las páginas legales (VITE_LANDING_ONLY=true al construir). Sirve para publicar la
 * landing antes que la aplicación: no hay sesión ni paneles, y "Entrar" no se muestra.
 */
export const LANDING_ONLY = import.meta.env.VITE_LANDING_ONLY === "true";
