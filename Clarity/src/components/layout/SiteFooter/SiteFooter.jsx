import React from "react";
import { Link } from "react-router-dom";
import { CONTACT_EMAIL, LEGAL_ROUTES, SITE_NAME } from "@/lib/site";
import "./SiteFooter.css";

/** Pie de página de las páginas públicas (landing y documentos legales). */
const SiteFooter = () => (
  <footer className="site-footer">
    <div className="site-footer__inner">
      <img src="/assets/logo/logo-horizontal-dark.svg" alt={SITE_NAME} className="site-footer__logo" />
      <div className="site-footer__info">
        <nav className="site-footer__links" aria-label="Enlaces del sitio">
          <Link to="/quienes-somos">¿Quiénes somos?</Link>
          <Link to={LEGAL_ROUTES.privacy}>Privacidad</Link>
          <Link to={LEGAL_ROUTES.terms}>Términos</Link>
          {CONTACT_EMAIL && <a href={`mailto:${CONTACT_EMAIL}`} title={CONTACT_EMAIL}>Contacto</a>}
        </nav>
        <p className="site-footer__legal">© {new Date().getFullYear()} {SITE_NAME}</p>
      </div>
    </div>
  </footer>
);

export default SiteFooter;
