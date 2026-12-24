import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Building2 } from "lucide-react";
import { Card, Button, GoogleIcon } from "@/components/ui";
import { Alert, PageLoader } from "@/components/feedback";
import { apiFetch } from "@/lib/apiClient";
import "./AcceptInvite.css";


const ERROR_MESSAGES = {
  email_mismatch: "Continuaste con una cuenta de Google distinta a la que se invitó. Intenta de nuevo con el mismo correo.",
  membership_failed: "No pudimos activar tu acceso. Contacta a quien te invitó.",
  cancelled: "Cancelaste el inicio de sesión con Google. Puedes volver a intentarlo cuando quieras.",
  oauth_failed: "No pudimos iniciar tu sesión con Google. Inténtalo nuevamente.",
  account_conflict: "Este correo ya pertenece a otra organización de Clarity, y cada persona solo puede estar en una. Contacta a quien te invitó para que use otro correo.",
};

const STATUS_MESSAGES = {
  not_found: { title: "Invitación no válida", description: "No encontramos esta invitación." },
  error: { title: "No pudimos abrir la invitación", description: "Hubo un problema de conexión o del servidor. Tu invitación sigue vigente: inténtalo de nuevo en un momento.", retry: true },
  accepted: { title: "Ya aceptada", description: "Esta invitación ya fue aceptada anteriormente." },
  revoked: { title: "Invitación revocada", description: "Quien te invitó canceló esta invitación." },
  expired: { title: "Invitación expirada", description: "Pide que te envíen una nueva invitación." },
};

/**
 * Página pública donde una persona invitada (no un admin de Clarity) acepta
 * su invitación. El token identifica la invitación; el botón de Google lleva
 * el mismo token como `state`, y el callback del backend
 * (backend/routes/authRoutes.js) lo usa para crear la Organization
 * Membership en WorkOS cuando vuelve. Puerto de
 * ClarityAuth/app/accept-invite/page.tsx.
 */
const AcceptInvite = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const oauthError = searchParams.get("error");
  const [info, setInfo] = useState(undefined); // undefined = cargando
  const [attempt, setAttempt] = useState(0);

  // El hook se llama siempre (las reglas de hooks no permiten un `return`
  // antes) — adentro simplemente no hace nada si no hay token, ese caso se
  // resuelve más abajo en el render sin necesidad de guardar estado.
  useEffect(() => {
    if (!token) return;
    apiFetch(`/auth/accept-invite/${token}`)
      .then(async (res) => {
        // Un 429 o un 500 no son "invitación no encontrada": se distingue para no hacer creer que el enlace está roto.
        const body = await res.json().catch(() => null);
        if (!res.ok && !(res.status === 404 || body?.status === "not_found")) return { status: "error" };
        return body ?? { status: "error" };
      })
      .then(setInfo)
      .catch(() => setInfo({ status: "error" }));
  }, [token, attempt]);

  if (!token) {
    return <Message title="Invitación no válida" description="Falta el enlace completo de la invitación." />;
  }

  if (info === undefined) {
    return <PageLoader />;
  }

  if (info.status !== "pending") {
    const copy = STATUS_MESSAGES[info.status] ?? STATUS_MESSAGES.not_found;
    return (
      <Message
        title={copy.title}
        description={copy.description}
        onRetry={copy.retry ? () => { setInfo(undefined); setAttempt((n) => n + 1); } : undefined}
      />
    );
  }

  return (
    <div className="accept-invite-page theme-light">
      <div className="accept-invite-shell">
        <img src="/assets/logo/logo-horizontal-light.svg" alt="Clarity Learning" className="accept-invite-logo" />

        <Card padding="lg" className="accept-invite-card">
          <div className="accept-invite-icon">
            <Building2 size={26} />
          </div>
          <h1 className="accept-invite-title">Únete a {info.companyName ?? "tu empresa"}</h1>
          <p className="accept-invite-subtitle">Te invitaron a capacitarte en Clarity.</p>
          <dl className="accept-invite-facts">
            <div><dt>Correo</dt><dd>{info.email}</dd></div>
          </dl>

          {oauthError && <Alert variant="danger">{ERROR_MESSAGES[oauthError] ?? ERROR_MESSAGES.membership_failed}</Alert>}

          <Button as="a" href={info.authorizationUrl} variant="secondary" fullWidth size="lg" className="accept-invite-google-btn">
            <GoogleIcon />
            Aceptar con Google
          </Button>
          <p className="accept-invite-hint">¿No reconoces esta invitación? Puedes cerrar la página.</p>
        </Card>
      </div>
    </div>
  );
};

const Message = ({ title, description, onRetry }) => (
  <div className="accept-invite-page theme-light">
    <div className="accept-invite-shell">
      <img src="/assets/logo/logo-horizontal-light.svg" alt="Clarity Learning" className="accept-invite-logo" />
      <Card padding="lg" className="accept-invite-card accept-invite-card--centered">
        <h1 className="accept-invite-title">{title}</h1>
        <p className="accept-invite-subtitle">{description}</p>
        {onRetry && (
          <Button variant="primary" onClick={onRetry}>
            Reintentar
          </Button>
        )}
      </Card>
    </div>
  </div>
);

export default AcceptInvite;
