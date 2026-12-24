import React, { useState, useRef, useEffect, useId, useCallback } from "react";
import ReactDOM from "react-dom";
import "./Select.css";

/**
 * Select — Menú desplegable personalizado con soporte para portales.
 * Accesible con teclado: Enter/Espacio/↓ abren, ↑↓ Inicio/Fin mueven, Enter elige,
 * Escape cierra (sin cerrar el diálogo que lo contiene) y Tab cierra.
 *
 * @param {Array<{value: string, label: string}>} options - Opciones del select
 * @param {string} label       - Etiqueta del campo
 * @param {string} value       - Valor seleccionado
 * @param {Function} onChange  - Callback cuando cambia el valor
 * @param {string} placeholder - Texto por defecto cuando no hay selección
 * @param {boolean} disabled   - Deshabilita el control (no se abre ni responde al teclado)
 */
const Select = ({ options = [], label, ariaLabel, value, onChange, placeholder = "Seleccionar...", className = "", disabled = false, fullWidth: _fullWidth, ...props }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0, maxHeight: 260 });
  const containerRef = useRef(null);
  const controlRef = useRef(null);
  const dropdownRef = useRef(null);
  const baseId = useId();
  const controlId = `${baseId}-control`;
  const listId = `${baseId}-list`;

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = options[selectedIndex];

  const updateCoords = useCallback(() => {
    const rect = controlRef.current?.getBoundingClientRect();
    if (!rect) return;
    const listHeight = Math.min(260, options.length * 44 + 16);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < listHeight && spaceAbove > spaceBelow;
    const available = Math.max(80, openUp ? spaceAbove : spaceBelow);
    const maxHeight = Math.min(listHeight, available);
    setCoords({
      top: openUp ? Math.max(8, rect.top - maxHeight - 8) : Math.min(rect.bottom + 8, window.innerHeight - maxHeight - 8),
      left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)),
      width: Math.min(rect.width, window.innerWidth - 16),
      maxHeight,
    });
  }, [options.length]);

  const open = () => {
    if (disabled) return;
    setActiveIndex(Math.max(selectedIndex, 0));
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleClickOutside = (event) => {
      if (!containerRef.current?.contains(event.target) && !dropdownRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    updateCoords();
    window.addEventListener("scroll", updateCoords, true);
    window.addEventListener("resize", updateCoords);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", updateCoords, true);
      window.removeEventListener("resize", updateCoords);
    };
  }, [isOpen, updateCoords]);

  // Mantiene visible la opción resaltada cuando la lista tiene scroll.
  useEffect(() => {
    if (isOpen) dropdownRef.current?.children[activeIndex]?.scrollIntoView?.({ block: "nearest" });
  }, [isOpen, activeIndex]);

  const handleSelect = (option) => {
    onChange?.(option.value);
    setIsOpen(false);
    controlRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (!isOpen) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        open();
      }
      return;
    }
    const last = options.length - 1;
    if (e.key === "ArrowDown") setActiveIndex((i) => Math.min(i + 1, last));
    else if (e.key === "ArrowUp") setActiveIndex((i) => Math.max(i - 1, 0));
    else if (e.key === "Home") setActiveIndex(0);
    else if (e.key === "End") setActiveIndex(last);
    else if ((e.key === "Enter" || e.key === " ") && options[activeIndex]) handleSelect(options[activeIndex]);
    else if (e.key === "Escape") setIsOpen(false);
    else if (e.key === "Tab") {
      setIsOpen(false);
      return;
    } else return;
    e.preventDefault();
  };

  const dropdownMenu = (
    <ul
      id={listId}
      className="select-dropdown"
      role="listbox"
      aria-labelledby={label ? `${baseId}-label` : undefined}
      ref={dropdownRef}
      style={{
        position: "fixed",
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${coords.width}px`,
        maxHeight: `${coords.maxHeight}px`,
        zIndex: 9999,
      }}
    >
      {options.map((option, index) => (
        <li
          key={option.value}
          id={`${baseId}-opt-${index}`}
          role="option"
          aria-selected={value === option.value}
          className={["select-option", value === option.value && "select-option--selected", index === activeIndex && "select-option--active"].filter(Boolean).join(" ")}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => { e.stopPropagation(); handleSelect(option); }}
          onMouseEnter={() => setActiveIndex(index)}
        >
          {option.label}
          {value === option.value && (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <div className={`select-wrapper ${className}`} ref={containerRef} {...props}>
      {label && <label id={`${baseId}-label`} htmlFor={controlId} className="select-label">{label}</label>}
      <button
        type="button"
        id={controlId}
        ref={controlRef}
        className={`select-control ${isOpen ? "select-control--open" : ""}`}
        role="combobox"
        aria-label={ariaLabel || (label ? undefined : placeholder)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        disabled={disabled}
        aria-controls={isOpen ? listId : undefined}
        aria-activedescendant={isOpen ? `${baseId}-opt-${activeIndex}` : undefined}
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        onKeyDown={handleKeyDown}
      >
        <span className={`select-value ${!selectedOption ? "select-value--placeholder" : ""}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <span className="select-arrow" aria-hidden="true">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>
      {isOpen && ReactDOM.createPortal(dropdownMenu, document.body)}
    </div>
  );
};

export default Select;
