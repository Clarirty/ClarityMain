import React, { useState, useRef, useEffect } from "react";
import ReactDOM from "react-dom";
import { MoreVertical } from "lucide-react";
import "./ActionMenu.css";

/**
 * ActionMenu — Menú contextual desplegable (3 puntos) para tablas y tarjetas.
 * Incluye auto-posicionamiento inteligente (abre hacia arriba si está cerca del fondo).
 *
 * El dropdown se renderiza en un portal a `document.body` con `position:
 * fixed`, no como hijo absoluto del trigger — mismo patrón que ya usa
 * `Select.jsx`. Sin esto, cualquier fila dentro de una lista con scroll
 * (`overflow-y: auto` — las tablas de miembros, invitaciones, etc.) le
 * recortaba el menú apenas se abría cerca del borde del contenedor.
 *
 * @param {Array} items - Lista de acciones: [{ label, icon, onClick, danger, disabled }]
 * @param {string} ariaLabel - Etiqueta de accesibilidad
 * @param {string} align - Alineación del dropdown ('right' | 'left')
 * @param {string} className - Clase adicional para el wrapper
 */
const ActionMenu = ({
  items = [],
  ariaLabel = "Opciones de acción",
  align = "right",
  className = ""
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState(null); // { top | bottom, left | right }
  const wrapperRef = useRef(null);
  const dropdownRef = useRef(null);

  const updateCoords = () => {
    const trigger = wrapperRef.current?.querySelector(".action-menu-trigger");
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 180;

    setCoords({
      openUp,
      ...(openUp ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
      ...(align === "left" ? { left: rect.left } : { right: window.innerWidth - rect.right }),
    });
  };

  // Cerrar al hacer clic fuera (del trigger O del dropdown portado) o Escape;
  // reposicionar si la página scrollea o cambia de tamaño mientras está abierto.
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsOpen(false);
    };

    updateCoords();
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", updateCoords, true);
    window.addEventListener("resize", updateCoords);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", updateCoords, true);
      window.removeEventListener("resize", updateCoords);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `updateCoords` se redefine en cada render (no está memoizada); listarla dispararía este efecto en cada render en vez de solo cuando el menú se abre.
  }, [isOpen, align]);

  const handleToggle = (e) => {
    e.stopPropagation();
    setIsOpen((prev) => !prev);
  };

  const handleItemClick = (e, item) => {
    e.stopPropagation();
    if (item.disabled) return;
    setIsOpen(false);
    if (item.onClick) {
      item.onClick();
    }
  };

  // Filtrar items válidos
  const validItems = items.filter(Boolean);
  if (validItems.length === 0) return null;

  const dropdown = coords && (
    <div
      ref={dropdownRef}
      className={`action-menu-dropdown ${coords.openUp ? "action-menu-dropdown--up" : "action-menu-dropdown--down"}`}
      style={{
        position: "fixed",
        top: coords.top,
        bottom: coords.bottom,
        left: coords.left,
        right: coords.right,
      }}
      role="menu"
      onClick={(e) => e.stopPropagation()}
    >
      {validItems.map((item, index) => (
        <button
          key={index}
          type="button"
          className={`action-menu-item ${item.danger ? "is-danger" : ""} ${item.disabled ? "is-disabled" : ""}`}
          onClick={(e) => handleItemClick(e, item)}
          disabled={item.disabled}
          role="menuitem"
        >
          {item.icon && <span className="action-menu-item-icon">{item.icon}</span>}
          <span className="action-menu-item-label">{item.label}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className={`action-menu-wrapper ${className}`} ref={wrapperRef}>
      <button
        type="button"
        className={`action-menu-trigger ${isOpen ? "is-active" : ""}`}
        onClick={handleToggle}
        aria-label={ariaLabel}
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <MoreVertical size={18} />
      </button>

      {isOpen && coords && ReactDOM.createPortal(dropdown, document.body)}
    </div>
  );
};

export default ActionMenu;
