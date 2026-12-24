import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import Sidebar from "../Sidebar/Sidebar";
import Topbar from "../Topbar/Topbar";
import { getPanel, panelMenuItems } from "../panelItems";
import "./PanelShell.css";

/** La sección del menú que corresponde a la ruta actual (el prefijo más largo que coincide). */
const findCurrentItem = (items, pathname) =>
  items
    .filter((item) => pathname === item.path || pathname.startsWith(`${item.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0];

/**
 * Estructura común de los cuatro paneles: menú lateral, barra superior con migas y el
 * contenido. Orden de Tab: «Saltar al contenido» → menú → Mis paneles → barra superior → página.
 * Al cambiar de sección el foco pasa al h1 de la página nueva.
 *
 * @param {string}   panelId       - developer | admin | employee | provider
 * @param {Array}    menuItems     - Secciones del panel: { id, label, icon, path }
 * @param {Object}   user          - Sesión (useAuth)
 * @param {Function} onLogout
 * @param {node}     topbarAction  - Elemento extra en la barra superior (racha en Employee)
 * @param {node}     children      - Contenido (normalmente <SuspendedOutlet />)
 */
const PanelShell = ({ panelId, menuItems = [], user, onLogout, topbarAction, children }) => {
  const { pathname } = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const mainRef = useRef(null);
  const firstRender = useRef(true);

  const panel = getPanel(panelId);
  // La raíz del panel (/employee) muestra la primera sección, así que cuenta como ella.
  const isPanelRoot = /^\/[^/]+\/?$/.test(pathname);
  const current = findCurrentItem(menuItems, pathname) ?? (isPanelRoot ? menuItems[0] : undefined);
  const navItems = isPanelRoot && current ? menuItems.map((item) => (item === current ? { ...item, forceActive: true } : item)) : menuItems;
  // Solo un cambio de sección del menú mueve el foco; una URL nueva dentro de la misma sección (p. ej. abrir un desafío) no.
  const sectionKey = current?.id ?? pathname;
  const crumbs = [
    { label: panel?.label ?? "", to: menuItems[0]?.path },
    ...(current ? [{ label: current.label }] : []),
  ];

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    menuButtonRef.current?.focus();
  }, []);

  // Cajón abierto: Escape lo cierra y el foco entra al primer enlace del menú.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    document.querySelector("#app-sidebar .sidebar__item")?.focus();
    const onKeyDown = (event) => { if (event.key === "Escape") closeDrawer(); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, closeDrawer]);

  // Al cambiar de sección del menú: cierra el cajón y lleva el foco al h1 de la página nueva sin
  // mover la página. Si la sección todavía se está cargando (bajo demanda), el foco espera en el
  // contenido y pasa al h1 cuando aparece, salvo que la persona ya lo haya movido a otro sitio.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return undefined; }
    setDrawerOpen(false);
    const main = mainRef.current;
    if (!main) return undefined;
    const focusQuietly = (element) => {
      if (!element.hasAttribute("tabindex")) element.setAttribute("tabindex", "-1");
      element.focus({ preventScroll: true });
    };
    const tryHeading = () => {
      const heading = main.querySelector("h1");
      if (!heading) return false;
      if (document.activeElement === main || document.activeElement === document.body) focusQuietly(heading);
      return true;
    };
    focusQuietly(main);
    if (tryHeading()) return undefined;
    const observer = new MutationObserver(() => { if (tryHeading()) observer.disconnect(); });
    observer.observe(main, { childList: true, subtree: true });
    const stop = setTimeout(() => observer.disconnect(), 10000);
    return () => { observer.disconnect(); clearTimeout(stop); };
  }, [sectionKey]);

  return (
    <div className="panel-shell">
      <a className="panel-shell__skip" href="#panel-main">Saltar al contenido</a>
      <Sidebar
        panelLabel={panel?.shortLabel}
        menuItems={navItems}
        panels={panelMenuItems(user, panelId)}
        userData={user}
        drawerOpen={drawerOpen}
        onCloseDrawer={closeDrawer}
      />
      <div className="panel-shell__main">
        <Topbar
          crumbs={crumbs}
          action={topbarAction}
          userData={user}
          onLogout={onLogout}
          onOpenMenu={() => setDrawerOpen(true)}
          menuOpen={drawerOpen}
          menuButtonRef={menuButtonRef}
        />
        <main id="panel-main" ref={mainRef} className="panel-shell__content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
};

export default PanelShell;
