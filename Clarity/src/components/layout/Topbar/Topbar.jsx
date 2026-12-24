import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight, LogOut, Menu } from "lucide-react";
import { Avatar } from "../../ui";
import "./Topbar.css";
import { accountDetails } from "./accountDetails";

/**
 * Topbar de los paneles (no la de la landing): migas a la izquierda; a la derecha la acción
 * del panel (la racha en Employee) y el menú de cuenta. En móvil suma el botón que abre el
 * menú lateral y deja solo la última miga.
 *
 * @param {Array}    crumbs      - [{ label, to? }]; la última es la página actual
 * @param {node}     action      - Elemento opcional antes del menú de cuenta
 * @param {Object}   userData    - { full_name/name, email }
 * @param {Function} onLogout
 * @param {Function} onOpenMenu  - Abre el cajón del menú lateral (móvil)
 * @param {boolean}  menuOpen    - Estado del cajón, para aria-expanded
 * @param {Object}   menuButtonRef - Ref del botón de menú, para devolverle el foco al cerrar
 */
const Topbar = ({ crumbs = [], action, userData, onLogout, onOpenMenu, menuOpen = false, menuButtonRef }) => {
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);
  const userName = userData?.full_name || userData?.name || "Usuario";
  const userEmail = userData?.email || "";
  const details = accountDetails(userData);

  useEffect(() => {
    if (!accountOpen) return undefined;
    const onPointerDown = (event) => { if (!accountRef.current?.contains(event.target)) setAccountOpen(false); };
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setAccountOpen(false);
      accountRef.current?.querySelector(".topbar__account-btn")?.focus();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

  return (
    <header className="topbar">
      <button
        ref={menuButtonRef}
        type="button"
        className="topbar__menu-btn"
        aria-label="Abrir menú"
        aria-controls="app-sidebar"
        aria-expanded={menuOpen}
        onClick={onOpenMenu}
      >
        <Menu size={20} aria-hidden="true" />
      </button>

      <nav className="topbar__crumbs" aria-label="Migas de pan">
        <ol>
          {crumbs.map((crumb, index) => {
            const isLast = index === crumbs.length - 1;
            return (
              <li key={`${crumb.label}-${index}`} className={isLast ? "is-current" : "is-up"}>
                {isLast || !crumb.to
                  ? <span aria-current={isLast ? "page" : undefined}>{crumb.label}</span>
                  : <Link to={crumb.to}>{crumb.label}</Link>}
                {!isLast && <ChevronRight size={14} aria-hidden="true" className="topbar__crumb-sep" />}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="topbar__end">
        {action}
        <div className="topbar__account" ref={accountRef}>
          <button
            type="button"
            className="topbar__account-btn"
            aria-haspopup="true"
            aria-expanded={accountOpen}
            aria-label={`Cuenta de ${userName}`}
            onClick={() => setAccountOpen((value) => !value)}
          >
            <Avatar name={userName} size="sm" />
            <span className="topbar__account-name">{userName}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>

          {accountOpen && (
            <div className="topbar__account-menu">
              <div className="topbar__account-info">
                <p className="topbar__account-info-name">{userName}</p>
                {userEmail && <p className="topbar__account-info-email">{userEmail}</p>}
              </div>
              {details.length > 0 && (
                <dl className="topbar__account-details">
                  {details.map(([label, value]) => (
                    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                  ))}
                </dl>
              )}
              <button type="button" className="topbar__account-item" onClick={onLogout || (() => { window.location.href = "/"; })}>
                <LogOut size={16} aria-hidden="true" />
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Topbar;
