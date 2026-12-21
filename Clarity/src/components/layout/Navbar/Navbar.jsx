import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, PanelLeftClose, PanelLeftOpen, X, LogOut } from "lucide-react";
import { Button } from "../../ui";
import { LANDING_ONLY } from "../../../lib/landingOnly";
import "./Navbar.css";

/**
 * Navbar — Barra de navegación superior (utilizada principalmente en la landing page).
 *
 * @param {string} variant - "default" | "dashboard" (define el estilo visual y elementos a renderizar)
 * @param {Boolean} collapsed        - Estado de colapso del sidebar (solo variant="dashboard")
 * @param {Function} onToggleCollapse - Alterna el colapso del sidebar
 * @param {Function} onLogout        - Cierra la sesión real (si no se pasa, cae a redirigir a "/")
 */
const MOBILE_QUERY = "(max-width: 1024px)";

const Navbar = ({ variant = "default", collapsed, onToggleCollapse, onLogout, dashboardAction = null }) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();

  const isDashboard = variant === "dashboard" || location.pathname.startsWith("/developer");

  // Por debajo de 1024px, Sidebar.css convierte al sidebar en un cajón y ahí
  // `collapsed` pasa a significar "abierto" en vez de "reducido a 80px" —
  // significado invertido respecto a desktop. Sin este ajuste el ícono
  // (y su aria-label) quedaban al revés en mobile: mostraban "expandir"
  // con el cajón ya abierto, y viceversa.
  const [isMobileWidth, setIsMobileWidth] = useState(
    () => typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia(MOBILE_QUERY);
    const handleChange = (event) => setIsMobileWidth(event.matches);
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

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

  const isSidebarOpen = isMobileWidth ? collapsed : !collapsed;

  return (
    <header className={`navbar ${isDashboard ? "navbar--dashboard" : ""}`}>
      <div className="navbar__container">
        <div className="navbar__brand-group">
          <Link to="/" className="navbar__brand" onClick={handleBrandClick}>
            <img
              src="/assets/logo/logo-horizontal-light.svg"
              alt="Clarity Learning"
              className="navbar__logo"
            />
          </Link>

          {/* El control de colapso del sidebar vive acá, no adentro del
              propio sidebar: es chrome de la página (como en Notion/Linear),
              y antes dejaba una barra vacía dentro del sidebar sin nada más
              que ese botón. */}
          {isDashboard && onToggleCollapse && (
            <button
              type="button"
              className="navbar__sidebar-toggle"
              onClick={onToggleCollapse}
              aria-label={isSidebarOpen ? "Colapsar menú" : "Expandir menú"}
              aria-expanded={Boolean(isSidebarOpen)}
              aria-controls="app-sidebar"
              title={isSidebarOpen ? "Colapsar menú" : "Expandir menú"}
            >
              {isSidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
            </button>
          )}
        </div>

        <div className="navbar__actions">
          {isDashboard ? (
            <>{dashboardAction}<button className="navbar__logout-btn" onClick={onLogout || (() => window.location.href = "/")}>
              <span>Cerrar sesión</span>
              <LogOut size={18} className="show-mobile" />
            </button></>
          ) : (
            <>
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
            </>
          )}
        </div>
      </div>

      {!isDashboard && isMobileMenuOpen && (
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
