import React, { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import { ChevronDown, LogOut } from "lucide-react";
import { Avatar } from "../../ui";
import "./Sidebar.css";

/**
 * Sidebar — portado del panel de ClarityAuth (components/layout/sidebar.tsx):
 * colapsa con un botón explícito (vive en el Navbar, no acá — evita
 * duplicar la marca y una barra vacía dentro del sidebar) y el usuario vive
 * en un menú desplegable anclado abajo, como Notion/Linear/Slack, en vez de
 * una tarjeta de perfil suelta.
 */
const SidebarItem = ({ item, collapsed, onToggleCollapse }) => (
  <NavLink
    to={item.path}
    title={collapsed ? item.label : undefined}
    // En mobile "colapsado" = cajón abierto (ver Sidebar.css) — sin esto,
    // elegir una sección lo deja tapando la pantalla hasta que alguien lo
    // cierre a mano. En desktop `collapsed` ahí es el modo riel, nunca está
    // "abierto" tapando nada, así que este click no hace nada.
    onClick={() => {
      if (collapsed && window.matchMedia("(max-width: 1024px)").matches) onToggleCollapse?.();
    }}
    className={({ isActive }) =>
      `sidebar__nav-item ${item.featured ? "sidebar__nav-item--featured" : ""} ${isActive ? "sidebar__nav-item--active" : ""}`
    }
  >
    <span className="sidebar__nav-icon">{item.icon}</span>
    <span className="sidebar__nav-label">{item.label}</span>
  </NavLink>
);

const SidebarSection = ({ label, collapsed }) => (
  <div className="sidebar__section" aria-hidden="true">
    <span>{collapsed ? "•" : label}</span>
  </div>
);

/**
 * @param {Array} menuItems         - Lista de objetos { id, label, icon, path, section?, featured? }.
 *                                    `section` abre un grupo nuevo (línea y título) y `featured` resalta el ítem.
 * @param {Object} userData         - Identidad de la sesión: { full_name/name, email }
 * @param {Boolean} collapsed       - Estado de colapso (lo controla el layout padre)
 * @param {Function} onToggleCollapse - Alterna el colapso
 * @param {Function} onLogout       - Callback para cerrar sesión
 */
const Sidebar = ({
  menuItems = [],
  userData,
  collapsed = false,
  onToggleCollapse,
  onLogout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // En la franja móvil «colapsado» significa que el cajón está ABIERTO: Escape lo cierra, como cualquier panel superpuesto.
  useEffect(() => {
    if (!collapsed) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && window.matchMedia?.("(max-width: 1024px)").matches) onToggleCollapse?.();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [collapsed, onToggleCollapse]);

  // Cierra el menú de usuario al hacer click afuera o con Escape — mismo
  // patrón que UserMenu en ClarityAuth.
  useEffect(() => {
    if (!menuOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const userName = userData?.full_name || userData?.name || "Usuario";
  const userEmail = userData?.email || "";

  // Con el riel colapsado (80px) el desplegable de 240px queda desbordado y
  // sin contexto — mejor expandir el sidebar directamente. El menú de cuenta
  // (nombre, correo, cerrar sesión) solo tiene sentido una vez expandido.
  const handleTriggerClick = () => {
    if (collapsed) {
      onToggleCollapse?.();
      return;
    }
    setMenuOpen((value) => !value);
  };

  return (
    <>
      {/* Solo se ve/tiene efecto en la franja mobile (ver Sidebar.css) —
          cierra el cajón al tocar afuera. */}
      {collapsed && <button type="button" className="sidebar-backdrop" aria-label="Cerrar menú" tabIndex={-1} onClick={onToggleCollapse} />}

      <aside id="app-sidebar" className={`sidebar ${collapsed ? "sidebar--collapsed" : ""}`}>
      <div className="sidebar__inner">
        {/* El botón de colapso vive en el Navbar de arriba, no acá — ver
            Navbar.jsx. Dejaba una barra vacía dentro del sidebar sin nada
            más que ese botón. */}
        <nav className="sidebar__nav sidebar__scroll-content" aria-label="Menú principal">
          {menuItems.map((item) => item.type === "section" ? (
            <SidebarSection key={item.id} label={item.label} collapsed={collapsed} />
          ) : (
            <React.Fragment key={item.id}>
              {item.section && (
                <div className="sidebar__section">
                  <span className="sidebar__section-title">{item.section}</span>
                </div>
              )}
              <SidebarItem item={item} collapsed={collapsed} onToggleCollapse={onToggleCollapse} />
            </React.Fragment>
          ))}
        </nav>

        {/* Menú de cuenta, anclado al fondo. Reemplaza a la tarjeta de
            perfil fija de antes. Colapsado, el avatar no abre el
            desplegable: expande el sidebar (ver handleTriggerClick). */}
        <div className="sidebar__user-menu" ref={menuRef}>
          {menuOpen && !collapsed && (
            <div className="sidebar__user-dropdown">
              <div className="sidebar__user-dropdown-info">
                <p className="sidebar__user-dropdown-name">{userName}</p>
                {userEmail && <p className="sidebar__user-dropdown-email">{userEmail}</p>}
              </div>
              <div className="sidebar__user-dropdown-divider" />
              <button
                type="button"
                className="sidebar__user-dropdown-item sidebar__user-dropdown-item--danger"
                onClick={onLogout || (() => window.location.href = "/")}
              >
                <LogOut size={16} />
                Cerrar sesión
              </button>
            </div>
          )}

          <button
            type="button"
            className={`sidebar__user-trigger ${menuOpen ? "sidebar__user-trigger--open" : ""}`}
            onClick={handleTriggerClick}
            aria-expanded={collapsed ? undefined : menuOpen}
            title={collapsed ? `${userName} — expandir menú` : undefined}
          >
            <Avatar name={userName} size="sm" />
            {!collapsed && (
              <span className="sidebar__user-trigger-info">
                <span className="sidebar__user-trigger-name">{userName}</span>
                <span className="sidebar__user-trigger-email">{userEmail}</span>
              </span>
            )}
            {!collapsed && (
              <ChevronDown
                size={16}
                className={`sidebar__user-trigger-chevron ${menuOpen ? "sidebar__user-trigger-chevron--open" : ""}`}
              />
            )}
          </button>
        </div>
      </div>
      </aside>
    </>
  );
};

export default Sidebar;
