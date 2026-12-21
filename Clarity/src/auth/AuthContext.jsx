import React, { useCallback, useEffect, useMemo, useState } from "react";

import { AuthContext } from "./context";
import { PageLoader } from "../components/feedback";
import { API_URL, apiFetch, onSessionProblem } from "../lib/apiClient";

/**
 * Pide la identidad al backend. Deliberadamente no toca estado de React:
 * separar el fetch de la escritura de estado es lo que permite llamarlo
 * tanto desde un efecto como desde un handler sin duplicar lógica.
 *
 * Devuelve `failed: true` cuando no se pudo saber (backend caído, error 500,
 * sin conexión): eso no es lo mismo que "no hay sesión", y confundirlos mandaba
 * al login a quien tenía sesión de sobra.
 */
async function loadIdentity() {
  try {
    const res = await apiFetch("/auth/me");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { user: data.authenticated ? data.user : null, failed: false };
  } catch (error) {
    console.error("Error consultando la sesión:", error);
    return { user: null, failed: true };
  }
}

/**
 * Identidad de la sesión, resuelta por el backend.
 *
 * Reemplaza a `localStorage.clarity_user`, que no era una sesión sino un
 * objeto que el propio navegador se asignaba: cualquiera podía editarlo desde
 * la consola y cambiarse el rol. Acá el frontend no decide quién es nadie —
 * solo refleja lo que responde `GET /api/auth/me`, que a su vez verifica la
 * cookie sellada contra WorkOS.
 *
 * Todas las peticiones van con `credentials: "include"` porque la cookie es
 * httpOnly y cross-origin (front en 5173, API en 3001).
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  // true cuando no se pudo consultar la identidad (ver loadIdentity).
  const [identityError, setIdentityError] = useState(false);

  // Distingue "nunca inició sesión" (va a /login sin más) de "tenía sesión y
  // dejó de tenerla" (cookie vencida, o le revocaron el acceso — va a
  // /session-expired). Tiene que ser state, no una ref: React 19 no deja
  // leer una ref durante el render (ni siquiera dentro de un useMemo), y acá
  // hace falta que ProtectedRoute la vea en el mismo render en el que
  // `isAuthenticated` ya pasó a false.
  const [hadSession, setHadSession] = useState(false);

  // Mientras esto es true, el provider no renderiza `children` — cubre toda
  // la pantalla con el loader, sin importar en qué dashboard se hizo clic en
  // "Cerrar sesión". Sin esto, entre el clic y que el navegador realmente
  // cambie de página (window.location.href, no una navegación de React
  // Router) queda un hueco: `setUser(null)` ya corrió pero la ruta protegida
  // de abajo sigue montada, así que se ve el dashboard roto/vacío un
  // instante antes de irse — el mismo tipo de flash que pasaba en /login.
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Al montar, una sola consulta: ¿hay sesión? El estado se escribe en el
  // callback de la promesa y no en el cuerpo del efecto, y `cancelled` evita
  // hacerlo si el provider se desmontó mientras volaba el fetch (pasa en
  // desarrollo con el doble montaje de StrictMode).
  useEffect(() => {
    let cancelled = false;
    loadIdentity().then(({ user: identity, failed }) => {
      if (cancelled) return;
      if (identity) setHadSession(true);
      setUser(identity);
      setIdentityError(failed);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Relee la identidad desde el servidor. Se llama después de un login por
   * contraseña, no desde un efecto.
   */
  const refresh = useCallback(async () => {
    const { user: identity, failed } = await loadIdentity();
    // Un fallo de red o un 5xx puntual NO es «no hay sesión»: se conserva a la persona que ya estaba dentro
    // (el sondeo de /cargo-conflict la mandaba a /error por un solo fallo). Un 401 sí llega como `failed: false`.
    if (failed) {
      setIsLoading(false);
      return null;
    }
    if (identity) setHadSession(true);
    setUser(identity);
    setIdentityError(false);
    setIsLoading(false);
    return identity;
  }, []);

  // La API avisa cuando la sesión deja de valer a mitad de uso (cookie vencida
  // o revocada: 401) o cuando bloquean la cuenta (403 con código). Sin esto,
  // la pantalla seguía abierta con listas vacías y errores sueltos.
  useEffect(
    () =>
      onSessionProblem((problem) => {
        if (problem.status === 401) setUser(null);
        else refresh();
      }),
    [refresh]
  );

  /** Manda al usuario a Google vía WorkOS. `returnTo` lo trae de vuelta acá. */
  const loginWithGoogle = useCallback((returnTo) => {
    const qs = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : "";
    window.location.href = `${API_URL}/auth/login${qs}`;
  }, []);

  const logout = useCallback(async () => {
    // Se pone en true antes de cualquier `await` — cubre la pantalla en el
    // mismo tick del clic, no después de que vuelva el fetch.
    setIsLoggingOut(true);
    // Deliberado, no una expiración: si después alguien vuelve a una ruta
    // protegida sin sesión, que lo mande a /login y no a /session-expired.
    setHadSession(false);
    try {
      await apiFetch("/auth/logout", { method: "POST" });
      setUser(null);
      // Directo a /login, no a la página de logout hospedada por WorkOS: esa
      // dependía de un `session_id` que a veces ya estaba vencido y mostraba
      // un error de WorkOS en vez de dejar entrar a la persona. El motivo por
      // el que existía (que la próxima vez pida cuenta de nuevo) ya lo
      // resuelve `prompt: 'select_account'` en /login.
      window.location.href = "/login";
    } catch (error) {
      console.error("Error cerrando sesión:", error);
      setUser(null);
      window.location.href = "/login";
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      identityError,
      hadSession,
      refresh,
      loginWithGoogle,
      logout,
    }),
    [user, isLoading, identityError, hadSession, refresh, loginWithGoogle, logout]
  );

  return <AuthContext.Provider value={value}>{isLoggingOut ? <PageLoader /> : children}</AuthContext.Provider>;
}
