import React from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { Button } from "@/components/ui";
import "./StatusPage.css";

/**
 * Pantalla de página completa para un estado del que no se vuelve con un
 * toast ni un mensaje inline: no encontrado, sin permisos, sesión vencida,
 * error inesperado. Ocupa toda la página (sin navbar de marketing arriba,
 * ver el denylist en App.jsx) en vez de vivir metida en una tarjeta chica —
 * la composición completa es la pieza de diseño, no un cuadro flotando en
 * el medio de una pantalla vacía.
 *
 * @param {string} code - "404" | "403" | "401" | "500"
 * @param {React.ReactNode} icon
 * @param {string} title
 * @param {string} description
 * @param {string} actionLabel
 * @param {string} [actionTo] - ruta interna (usa <Link>)
 * @param {Function} [onAction] - si no hay `actionTo`, se ejecuta esto al hacer clic
 * @param {{label:string, onClick:Function}} [secondaryAction]
 */
const StatusPage = ({ code, icon, title, description, actionLabel, actionTo, onAction, secondaryAction }) => {
  // El ErrorBoundary de main.jsx está fuera del Router: ahí un <Link> lanzaba otra excepción
  // y la pantalla de error terminaba en blanco. Fuera del Router se usa un enlace normal.
  const inRouter = useInRouterContext();
  const linkProps = (to) => (inRouter ? { as: Link, to } : { as: "a", href: to });
  const { as: Brand, ...brandProps } = linkProps("/");

  return (
  <div className="status-page theme-light">
    <Brand {...brandProps} className="status-page-brand">
      <img src="/assets/logo/logo-horizontal-light.svg" alt="Clarity Learning" className="status-page-brand-logo" />
    </Brand>

    <div className="status-page-stage">
      <div className="status-page-ring" aria-hidden="true" />
      <div className="status-page-ring status-page-ring--outer" aria-hidden="true" />
      <p className="status-page-number">{code}</p>
      <div className="status-page-badge" aria-hidden="true">
        {icon}
      </div>
    </div>

    <h1 className="status-page-title">{title}</h1>
    <p className="status-page-description">{description}</p>

    <div className="status-page-actions">
      {actionTo ? (
        <Button {...linkProps(actionTo)} variant="primary" size="lg">
          {actionLabel}
        </Button>
      ) : (
        <Button onClick={onAction} variant="primary" size="lg">
          {actionLabel}
        </Button>
      )}
      {secondaryAction && (
        <Button onClick={secondaryAction.onClick} variant="ghost" size="lg">
          {secondaryAction.label}
        </Button>
      )}
    </div>
  </div>
  );
};

export default StatusPage;
