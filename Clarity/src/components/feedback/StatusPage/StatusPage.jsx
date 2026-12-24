import React from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { Button } from "@/components/ui";
import "./StatusPage.css";

/**
 * Pantalla de página completa para un estado del que no se vuelve con un toast ni un
 * mensaje inline: no encontrado, sin permisos, sesión vencida, error inesperado, cuenta
 * suspendida. Sobria: logo arriba y, al centro, el código como dato, el título, la
 * explicación y las acciones, alineados a la izquierda.
 *
 * Lleva `data-ui="app"` en su propio contenedor porque también la dibuja el ErrorBoundary,
 * fuera del layout que marca <body>.
 *
 * @param {string} code - "404" | "403" | "401" | "500" (opcional)
 * @param {string} [codeLabel] - etiqueta en palabras, en vez de "Error {code}"
 * @param {React.ReactNode} icon - Se conserva por compatibilidad; el diseño no lo muestra
 * @param {string} title
 * @param {string} description
 * @param {string} actionLabel
 * @param {string} [actionTo] - ruta interna (usa <Link>)
 * @param {Function} [onAction] - si no hay `actionTo`, se ejecuta esto al hacer clic
 * @param {{label:string, onClick:Function}} [secondaryAction]
 */
// eslint-disable-next-line no-unused-vars
const StatusPage = ({ code, codeLabel, icon, title, description, actionLabel, actionTo, onAction, secondaryAction }) => {
  // El ErrorBoundary de main.jsx está fuera del Router: ahí un <Link> lanzaba otra excepción
  // y la pantalla de error terminaba en blanco. Fuera del Router se usa un enlace normal.
  const inRouter = useInRouterContext();
  const linkProps = (to) => (inRouter ? { as: Link, to } : { as: "a", href: to });
  const { as: Brand, ...brandProps } = linkProps("/");

  return (
    <div className="status-page theme-light" data-ui="app" data-theme="light">
      <header className="status-page-top">
        <Brand {...brandProps} className="status-page-brand">
          <img src="/assets/logo/logo-horizontal-light.svg" alt="Clarity Learning" className="status-page-brand-logo" />
        </Brand>
      </header>

      <main className="status-page-body">
        <div className="status-page-block">
          {(codeLabel || code) && <p className="status-page-code">{codeLabel || `Error ${code}`}</p>}
          <h1 className="status-page-title">{title}</h1>
          <p className="status-page-description">{description}</p>

          <div className="status-page-actions">
            {actionTo ? (
              <Button {...linkProps(actionTo)} variant="primary">{actionLabel}</Button>
            ) : (
              <Button onClick={onAction} variant="primary">{actionLabel}</Button>
            )}
            {secondaryAction && (
              <Button onClick={secondaryAction.onClick} variant="secondary">{secondaryAction.label}</Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default StatusPage;
