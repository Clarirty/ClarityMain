import React from "react";
import { Link, NavLink } from "react-router-dom";
import { Avatar } from "../../ui";
import "./Sidebar.css";

/**
 * Sidebar del rediseño: siempre azul de marca, a toda la altura y con el logo arriba.
 * El ancho lo decide la ventana (ver Sidebar.css), no un botón:
 *   ≥ 1280 px  expandido (248 px)
 *   768–1279   riel compacto (64 px), solo íconos con su nombre en `title`
 *   < 768      cajón que abre el botón de menú de la barra superior
 */
const SidebarLink = ({ item, onNavigate }) => {
  const content = (
    <>
      <span className="sidebar__icon" aria-hidden="true">{item.icon}</span>
      <span className="sidebar__label">{item.label}</span>
    </>
  );
  // El panel actual en «Mis paneles» va resaltado aunque la sección abierta no sea su inicio.
  if (item.current) {
    return <Link to={item.path} title={item.label} onClick={onNavigate} aria-current="true" className="sidebar__item is-active">{content}</Link>;
  }
  return (
    <NavLink to={item.path} title={item.label} onClick={onNavigate} aria-current={item.forceActive ? "page" : undefined} className={({ isActive }) => `sidebar__item ${isActive || item.forceActive ? "is-active" : ""}`}>
      {content}
    </NavLink>
  );
};

const SidebarGroup = ({ title, items, onNavigate }) => (
  <div className="sidebar__group">
    <p className="sidebar__group-title">{title}</p>
    <span className="sidebar__rail-sep" aria-hidden="true" />
    {items.map((item) => <SidebarLink key={item.id} item={item} onNavigate={onNavigate} />)}
  </div>
);

/**
 * @param {string}   panelLabel  - Nombre corto del panel, titula el menú («Administración»)
 * @param {Array}    menuItems   - Secciones del panel: { id, label, icon, path }
 * @param {Array}    panels      - «Mis paneles» (panelMenuItems): { id, label, icon, path, current }
 * @param {Object}   userData    - Identidad de la sesión: { full_name/name, email }
 * @param {boolean}  drawerOpen  - Cajón abierto (solo tiene efecto en móvil)
 * @param {Function} onCloseDrawer - Cierra el cajón (fondo, Escape o al navegar)
 */
const Sidebar = ({ panelLabel, menuItems = [], panels = [], userData, drawerOpen = false, onCloseDrawer }) => {
  const userName = userData?.full_name || userData?.name || "Usuario";
  const userDetail = userData?.companyName || userData?.email || "";
  const closeIfDrawer = () => { if (drawerOpen) onCloseDrawer?.(); };

  return (
    <>
      {drawerOpen && <button type="button" className="sidebar-backdrop" aria-label="Cerrar menú" tabIndex={-1} onClick={onCloseDrawer} />}

      <aside id="app-sidebar" className={`sidebar ${drawerOpen ? "sidebar--open" : ""}`}>
        <div className="sidebar__brand">
          <img className="sidebar__logo" src="/assets/logo/logo-horizontal-dark.svg" alt="Clarity Learning" />
          <img className="sidebar__mark" src="/assets/logo/mark-dark.svg" alt="Clarity Learning" />
        </div>

        <nav className="sidebar__nav" aria-label="Menú principal">
          <SidebarGroup title={panelLabel} items={menuItems} onNavigate={closeIfDrawer} />
          {panels.length > 0 && <SidebarGroup title="Mis paneles" items={panels} onNavigate={closeIfDrawer} />}
        </nav>

        <div className="sidebar__who" title={userName}>
          <Avatar name={userName} size="sm" />
          <span className="sidebar__who-text">
            <span className="sidebar__who-name">{userName}</span>
            {userDetail && <span className="sidebar__who-detail">{userDetail}</span>}
          </span>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
