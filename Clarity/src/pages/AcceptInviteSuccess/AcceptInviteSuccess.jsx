import React from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { Card, Button } from "@/components/ui";
import "../AcceptInvite/AcceptInvite.css";

/**
 * Puerto de ClarityAuth/app/accept-invite/success/page.tsx.
 *
 * Aceptar la invitación crea la membresía en WorkOS pero, a propósito, no
 * abre sesión acá mismo (ver acceptInvitation en authRoutes.js) — la persona
 * todavía tiene que ir a /login y entrar con Google. Antes esta pantalla no
 * lo dejaba claro ("puedes cerrar esta ventana", sin ningún botón).
 */
const AcceptInviteSuccess = () => {
  const [searchParams] = useSearchParams();
  const company = searchParams.get("company");

  return (
    <div className="accept-invite-page theme-light">
      <div className="accept-invite-shell">
        <img src="/assets/logo/logo-horizontal-light.svg" alt="Clarity Learning" className="accept-invite-logo" />

        <Card padding="lg" className="accept-invite-card accept-invite-card--centered">
          <div className="accept-invite-icon accept-invite-icon--success">
            <CheckCircle2 size={26} />
          </div>
          <h1 className="accept-invite-title">Listo</h1>
          <p className="accept-invite-subtitle">
            Ya tienes acceso{company ? ` a ${company}` : ""}. Inicia sesión con la misma cuenta de Google para entrar.
          </p>
          <Button as="a" href="/login" variant="secondary" fullWidth size="lg">
            Iniciar sesión
          </Button>
        </Card>
      </div>
    </div>
  );
};

export default AcceptInviteSuccess;
