import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import { PageLoader } from "../components/feedback";
import { useAuth } from "./useAuth";

/**
 * Guard de rutas privadas.
 *
 * Hasta ahora `/developer`, `/admin` y `/employee` eran accesibles escribiendo
 * la URL: no había ninguna verificación en el frontend ni en el backend. Este
 * componente cierra la mitad del frontend; la otra mitad (que la API no
 * entregue datos sin sesión) es la Fase 5.
 *
 * Es deliberadamente una comodidad de navegación, no una medida de seguridad:
 * lo único que de verdad protege los datos es `requireAuth`/`requireAdmin` en
 * Express. Acá solo se evita mostrarle a alguien una pantalla que no le
 * corresponde.
 *
 * @param {string[]} [allow] Roles permitidos. Si se omite, basta con estar autenticado.
 * @param {boolean} [allowProviderAccess] También deja pasar a quien tiene `user.providerAccess`.
 * @param {(user: object) => boolean} [canEnter] Condición extra además del rol (p. ej. un Admin solo entra al panel de empleado si su empresa lo capacita).
 */
export default function ProtectedRoute({ allow, allowProviderAccess = false, canEnter }) {
  const { user, isLoading, isAuthenticated, hadSession, identityError } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <PageLoader />;
  }

  // No se pudo consultar la sesión (backend caído, error del servidor): no se
  // sabe si hay sesión, así que no se manda al login como si no la hubiera.
  if (identityError) {
    return <Navigate to="/error" replace />;
  }

  if (!isAuthenticated) {
    // Tenía sesión y dejó de tenerla (cookie vencida, acceso revocado) es un
    // caso distinto de "nunca inició sesión" — avisarle en vez de mandarlo
    // derecho al login como si nada.
    if (hadSession) {
      return <Navigate to="/session-expired" replace />;
    }
    // `state.from` deja volver a donde quería ir después de loguearse.
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  // Autenticado pero en el dashboard equivocado: antes se lo mandaba en
  // silencio al suyo. Ahora se le explica qué pasó (/forbidden ya lo manda
  // de vuelta con un botón), más transparente que aparecer en otro lado sin
  // ninguna explicación.
  // `allowProviderAccess`: además de los roles de `allow`, deja pasar a quien
  // tiene otro rol principal pero es jefe/profesor de un proveedor.
  const hasProviderAccess = allowProviderAccess && Boolean(user.providerAccess);
  if ((allow && !allow.includes(user.role) && !hasProviderAccess) || (canEnter && !canEnter(user))) {
    return <Navigate to="/forbidden" replace />;
  }

  // Suspendida o de una empresa inactiva (ver accountStatus en
  // identityService.js) — bloqueada de todo, antes que cualquier otro
  // chequeo (onboarding, cargo). La verificación real es del lado del
  // backend (requireAuth ya rechaza estas cuentas en cada request); esto
  // solo evita mostrarle el dashboard un instante antes de que las llamadas
  // a la API empiecen a fallar.
  if (user.accountStatus !== "active" && location.pathname !== "/account-suspended") {
    return <Navigate to="/account-suspended" replace />;
  }

  if (user.accountStatus === "active" && location.pathname === "/account-suspended") {
    return <Navigate to={user.route} replace />;
  }

  // Cuenta nueva que todavía no confirmó su nombre (ver linkLmsUser /
  // Onboarding.jsx) — antes de dejarla entrar a cualquier dashboard, sea
  // cual sea la URL que haya escrito.
  if (!user.onboardingCompleted && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }

  // Ya lo completó pero insiste en volver a /onboarding — no tiene sentido
  // repetirlo, a su panel.
  if (user.onboardingCompleted && location.pathname === "/onboarding") {
    return <Navigate to={user.route} replace />;
  }

  // El responsable (Admin) de la empresa todavía no completó el cuestionario
  // de información de la empresa — obligatorio antes de su dashboard. Va
  // después del onboarding personal y antes del chequeo de cargo.
  // Solo con el onboarding personal ya hecho: si no, este guard y el de arriba
  // se mandan de uno al otro sin fin (/onboarding <-> /company-onboarding).
  if (user.onboardingCompleted && user.companyContextCompleted === false && location.pathname !== "/company-onboarding") {
    return <Navigate to="/company-onboarding" replace />;
  }

  if (user.companyContextCompleted !== false && location.pathname === "/company-onboarding") {
    return <Navigate to={user.route} replace />;
  }

  // El cargo que eligió en /onboarding no coincide con el que registró la
  // empresa al invitarla — bloqueada hasta que alguien lo resuelva (ver
  // CargoConflict.jsx), no entra a ningún dashboard mientras tanto.
  if (user.cargoStatus === "mismatch" && location.pathname !== "/cargo-conflict") {
    return <Navigate to="/cargo-conflict" replace />;
  }

  if (user.cargoStatus !== "mismatch" && location.pathname === "/cargo-conflict") {
    return <Navigate to={user.route} replace />;
  }

  return <Outlet />;
}
