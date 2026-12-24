import React, { useEffect, useRef } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Card, Button, GoogleIcon } from "../../components/ui";
import "./Login.css";

import { PageLoader, useToast } from "../../components/feedback";
import { safeReturnTo } from "@/lib/safeReturnTo";
import { useAuth } from "../../auth/useAuth";

// Un mensaje por causa real, no un genérico "algo falló" para todo — cada
// código lo pone el backend (ver GET /auth/callback en authRoutes.js) según
// lo que efectivamente pasó, no según dónde cayó en el try/catch.
const SSO_ERRORS = {
  oauth_failed: "No pudimos iniciar tu sesión con Google. Inténtalo nuevamente.",
  session_failed: "Tu identidad se verificó, pero no pudimos abrir la sesión. Inténtalo nuevamente.",
  not_invited: "Esa cuenta de Google no tiene invitación a Clarity Learning. Pídele a quien administra tu empresa que te invite, o prueba con otra cuenta.",
};
// Cancelar en la pantalla de Google no es una falla del sistema — se avisa
// distinto (info, no error) para no hacerlo sonar como que algo se rompió.
const SSO_INFO = {
  cancelled: "Cancelaste el inicio de sesión con Google.",
};

/**
 * Login único, sin selector de rol previo: el rol real siempre sale de la
 * sesión (`resolveLmsIdentity`), nunca de algo elegido en esta pantalla.
 * El único camino de acceso es Google, vía WorkOS.
 */
const Login = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, isLoading, loginWithGoogle } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Evita mostrar el mismo error dos veces: en desarrollo, StrictMode monta
  // cada efecto dos veces seguidas a propósito (para detectar efectos
  // impuros) — ambas invocaciones leen la URL antes de que la primera llegue
  // a sacarle el `?error=`, así que sin esto se ven dos toasts idénticos. No
  // pasa en producción (ahí cada efecto corre una sola vez), pero es
  // confuso al probar.
  const shownSsoErrorRef = useRef(null);

  // Vuelta del callback de WorkOS (/login?sso=ok) y errores de OAuth. El
  // backend no decide a qué dashboard mandar a nadie: redirige acá y el
  // ruteo por rol se resuelve en un solo lugar, con lo que diga /auth/me.
  useEffect(() => {
    const ssoError = searchParams.get("error");
    if (!ssoError || shownSsoErrorRef.current === ssoError) return;
    shownSsoErrorRef.current = ssoError;

    if (SSO_INFO[ssoError]) {
      toast.info(SSO_INFO[ssoError]);
    } else {
      toast.error(SSO_ERRORS[ssoError] ?? SSO_ERRORS.oauth_failed);
    }
    // Se saca de la URL apenas se muestra: si no, sigue ahí para siempre (un
    // refresh, o cualquier otro cambio que reevalúe este efecto, lo volvería
    // a mostrar en bucle).
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("error");
        return next;
      },
      { replace: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `setSearchParams` cambia de referencia en cada render (no es estable como un `dispatch`); incluirla reintroduciría el mismo bucle que esto arregla.
  }, [searchParams, toast]);

  // Google la reconoció (`?sso=ok`) pero no hay identidad en Clarity: nunca aceptó una invitación, o ya no la tiene.
  // Antes volvía al formulario sin decir nada, como si no hubiera pasado nada.
  useEffect(() => {
    if (isLoading || user || searchParams.get("sso") !== "ok" || shownSsoErrorRef.current === "not_invited") return;
    shownSsoErrorRef.current = "not_invited";
    toast.error(SSO_ERRORS.not_invited);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("sso");
        return next;
      },
      { replace: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `setSearchParams` cambia de referencia en cada render; ver la nota del efecto de arriba.
  }, [isLoading, user, searchParams, toast]);

  useEffect(() => {
    if (isLoading || !user) return;
    const returnTo = safeReturnTo(searchParams.get("returnTo"));
    navigate(returnTo || user.route || "/", { replace: true });
  }, [isLoading, user, navigate, searchParams]);

  // Todavía no se sabe si hay sesión, o ya se sabe que sí y el efecto de
  // arriba está por redirigir: en cualquiera de los dos casos, mostrar el
  // formulario de login sería un flash sin sentido antes de mandar a la
  // persona a su panel — típicamente pasa justo al volver de Google.
  if (isLoading || user) {
    return <PageLoader />;
  }

  return (
    <div className="login-page">
      <div className="login-brand-panel">
        <img src="/assets/logo/mark-dark.svg" alt="" className="login-brand-watermark" />
        <div className="login-brand-content">
          <span className="login-brand-accent" aria-hidden="true" />
          <Link to="/" className="login-brand-wordmark" aria-label="Clarity Learning">
            <img src="/assets/logo/logo-horizontal-dark.svg" alt="" />
          </Link>
          <h2 className="login-brand-tagline">La misma claridad, para todo tu equipo.</h2>
          <p className="login-brand-subtext">Capacitación pensada para fortalecer las competencias de tu equipo en el trabajo.</p>
        </div>
      </div>

      <div className="login-form-panel theme-light">
      <div className="login-shell">
        <Button as={Link} to="/" variant="ghost" size="sm" className="login-back-btn" iconLeft={<ArrowLeft size={15} />}>
          Volver al inicio
        </Button>

        <Link to="/" className="login-wordmark" aria-label="Clarity Learning">
          <img src="/assets/logo/logo-horizontal-light.svg" alt="" />
        </Link>

        <Card variant="default" padding="lg" className="login-card">
          <div className="login-header">
            <h1>Bienvenido de nuevo</h1>
            <p>Inicia sesión para entrar a tu panel.</p>
          </div>

          <Button
            type="button"
            variant="secondary"
            fullWidth
            size="lg"
            className="login-google-btn"
            onClick={() => loginWithGoogle(searchParams.get("returnTo") || undefined)}
          >
            <GoogleIcon />
            Continuar con Google
          </Button>
          <p className="login-hint">Usa el correo con el que recibiste tu invitación.</p>

        </Card>
      </div>
      </div>
    </div>
  );
};

export default Login;
