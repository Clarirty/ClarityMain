import React from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { Badge, Card, Button } from "@/components/ui";
import { useAuth } from "@/auth/useAuth";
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
  const { user, logout } = useAuth();

  return (
    <div className="accept-invite-page theme-light">
      <div className="accept-invite-shell">
        <img src="/assets/logo/logo-horizontal-light.svg" alt="Clarity Learning" className="accept-invite-logo" />

        <Card padding="lg" className="accept-invite-card accept-invite-card--centered">
          <div className="accept-invite-icon accept-invite-icon--success">
            <CheckCircle2 size={26} />
          </div>
          <Badge variant="success" dot={false} className="accept-invite-badge">Invitación aceptada</Badge>
          <h1 className="accept-invite-title">{company ? `Ya haces parte de ${company}` : "Ya tienes acceso"}</h1>
          <p className="accept-invite-subtitle">Inicia sesión con la misma cuenta de Google para entrar.</p>
          {user ? (
            <>
              {/* Si /login viera la sesión anterior, mandaría a la persona de vuelta a su panel sin dejarle entrar con la cuenta invitada. */}
              <p className="accept-invite-subtitle">Este navegador ya tiene una sesión abierta como {user.email}.</p>
              <Button variant="secondary" fullWidth size="lg" onClick={logout}>
                Cerrar esa sesión e iniciar con la cuenta invitada
              </Button>
            </>
          ) : (
            <Button as="a" href="/login" variant="primary" fullWidth size="lg">
              Iniciar sesión
            </Button>
          )}
        </Card>
      </div>
    </div>
  );
};

export default AcceptInviteSuccess;
