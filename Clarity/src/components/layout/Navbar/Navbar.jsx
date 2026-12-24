import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { Button } from "../../ui";
import { LANDING_ONLY } from "../../../lib/landingOnly";
import "./Navbar.css";

/**
 * Navbar — Barra superior de las páginas de marketing (landing y legales).
 * Los paneles usan su propio shell (Sidebar + Topbar).
 */
const Navbar = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();

  // Escape cierra el menú móvil.
  useEffect(() => {
    if (!isMobileMenuOpen) return undefined;
    const handleKey = (event) => { if (event.key === "Escape") setIsMobileMenuOpen(false); };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isMobileMenuOpen]);

  // En la landing el logo sube al inicio; en las demás páginas navega a "/".
  const handleBrandClick = (event) => {
    if (location.pathname !== "/") return;
    event.preventDefault();
    window.history.replaceState(null, "", "/");
    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  };

  return (
    <header className="navbar">
      <div className="navbar__container">
        <div className="navbar__brand-group">
          <Link to="/" className="navbar__brand" onClick={handleBrandClick}>
            <img
              src="/assets/logo/logo-horizontal-light.svg"
              alt="Clarity Learning"
              className="navbar__logo"
            />
          </Link>
        </div>

        <div className="navbar__actions">
          {!LANDING_ONLY && <Button as={Link} to="/login" variant="ghost" size="sm">Entrar</Button>}
          <Button as="a" href="/#acceso" variant="primary" size="sm">Solicitar acceso</Button>
          <button
            type="button"
            className="navbar__toggle"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={isMobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {isMobileMenuOpen && (
        <div className="navbar__mobile--open">
          {!LANDING_ONLY && <Link onClick={() => setIsMobileMenuOpen(false)} to="/login">Entrar</Link>}
          <Button as="a" href="/#acceso" variant="primary" fullWidth onClick={() => setIsMobileMenuOpen(false)}>
            Solicitar acceso
          </Button>
        </div>
      )}
    </header>
  );
};

export default Navbar;
