import React, { useEffect, useId, useRef, useState } from "react";
import ReactDOM from "react-dom";
import { Search, X } from "lucide-react";
import Input from "../Input/Input";
import "../Select/Select.css";
import "./MultiSearchSelect.css";

/** Minúsculas y sin tildes, para que "gestion" encuentre "Gestión". */
const normalizeSearch = (text) => String(text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Primero lo que empieza por lo escrito y luego lo que lo contiene (en el nombre o en el detalle). */
function findMatches(options, query) {
  const needle = normalizeSearch(query);
  if (!needle) return options;
  const keyed = options.map((option) => ({ option, name: normalizeSearch(option.label), rest: normalizeSearch(`${option.meta || ""} ${option.keywords || ""}`) }));
  const starts = keyed.filter(({ name }) => name.startsWith(needle));
  const contains = keyed.filter(({ name, rest }) => !name.startsWith(needle) && (name.includes(needle) || rest.includes(needle)));
  return [...starts, ...contains].map(({ option }) => option);
}

/**
 * MultiSearchSelect — buscador para elegir varias opciones de una lista larga (personas, grupos, empresas): se
 * escribe y aparecen sugerencias en el mismo menú que `Select`; lo elegido queda como fichas que se pueden quitar.
 *
 * @param {{ value: string, label: string, meta?: string, keywords?: string, icon?: React.ReactNode }[]} options
 * @param {string[]} selected - Valores elegidos
 * @param {(values: string[]) => void} onChange
 * @param {object[]} [selectedItems] - Fichas a mostrar ({ value, label, icon, invalid }) si no están en `options`
 * @param {(query: string) => void} [onQueryChange] - Si se pasa, la búsqueda es remota: `options` ya son los resultados
 * @param {React.ReactNode} [menuMessage] - Mensaje del menú en lugar de las opciones (p. ej. "Buscando…")
 * @param {boolean} [readOnly] - Solo muestra las fichas
 * @param {string} [inputLabel] - Nombre accesible del campo cuando no lleva `label` visible
 * @param {boolean} [closeOnSelect] - Cierra el menú al elegir (para cuando se elige una sola cosa a la vez)
 */
export default function MultiSearchSelect({
  label, placeholder = "Escribe para buscar…", options, selected, onChange, selectedItems, onQueryChange, menuMessage,
  limit = 8, emptyText = "No encontramos coincidencias.", helperText, error, readOnly = false, chipsLabel, inputLabel, id,
  closeOnSelect = false,
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const listId = `${inputId}-list`;
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
  const inputRef = useRef(null);
  const chosen = new Set(selected);

  const available = options.filter((option) => !chosen.has(option.value));
  const matches = onQueryChange ? available : findMatches(available, query);
  const shown = matches.slice(0, limit);
  const hidden = matches.length - shown.length;

  const measure = () => {
    const rect = inputRef.current?.getBoundingClientRect();
    if (rect) setCoords({ top: rect.bottom, left: rect.left, width: rect.width });
  };

  // El menú es `position: fixed`: si la página o el panel lateral se desplazan, hay que recolocarlo.
  useEffect(() => {
    if (!isOpen) return undefined;
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [isOpen]);

  const open = () => { measure(); setIsOpen(true); };
  const changeQuery = (text) => { setQuery(text); setActiveIndex(0); onQueryChange?.(text); open(); };

  const add = (option) => {
    onChange([...selected, option.value]);
    changeQuery("");
    // Si solo se elige una cosa, el menú se cierra para dejar ver la ficha elegida (el foco sigue en el campo).
    if (closeOnSelect) setIsOpen(false);
    inputRef.current?.focus();
  };
  const remove = (value) => onChange(selected.filter((item) => item !== value));

  const handleKeyDown = (event) => {
    if (event.key === "Escape") { setIsOpen(false); return; }
    if (event.key === "Backspace" && !query && selected.length) { remove(selected[selected.length - 1]); return; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) { open(); return; }
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => (shown.length ? (index + step + shown.length) % shown.length : 0));
    }
    if (event.key === "Enter" && isOpen && shown[activeIndex]) {
      event.preventDefault();
      add(shown[activeIndex]);
    }
  };

  const byValue = new Map([...(selectedItems || []), ...options].map((option) => [option.value, option]));
  const chips = selected.map((value) => byValue.get(value) || { value, label: "…" });

  const menu = (
    <ul id={listId} className="select-dropdown multi-search__menu" role="listbox" aria-label={label || placeholder}
      style={{ position: "fixed", top: `${coords.top + 6}px`, left: `${coords.left}px`, width: `${coords.width}px`, zIndex: 9999 }}>
      {menuMessage ? <li className="select-option select-option--empty">{menuMessage}</li>
        : shown.length === 0 ? <li className="select-option select-option--empty">{emptyText}</li>
        : shown.map((option, index) => (
          <li
            key={option.value}
            id={`${inputId}-option-${index}`}
            role="option"
            aria-selected={index === activeIndex}
            className={["select-option", "multi-search__option", index === activeIndex && "select-option--active"].filter(Boolean).join(" ")}
            // mousedown (no click): evita que el campo pierda el foco antes de elegir.
            onMouseDown={(event) => { event.preventDefault(); add(option); }}
            onMouseEnter={() => setActiveIndex(index)}
          >
            {option.icon && <span className="multi-search__option-icon" aria-hidden="true">{option.icon}</span>}
            <span className="multi-search__option-text">
              <span>{option.label}</span>
              {option.meta && <small>{option.meta}</small>}
            </span>
          </li>
        ))}
      {!menuMessage && hidden > 0 && <li className="select-option select-option--empty multi-search__more">Hay {hidden} más. Sigue escribiendo para encontrarlos.</li>}
    </ul>
  );

  return (
    <div className="multi-search">
      {!readOnly && (
        <Input
          id={inputId}
          ref={inputRef}
          label={label}
          aria-label={label ? undefined : inputLabel || placeholder}
          type="search"
          value={query}
          placeholder={placeholder}
          iconLeft={<Search size={16} />}
          onChange={(event) => changeQuery(event.target.value)}
          onFocus={open}
          onClick={open}
          onBlur={() => setIsOpen(false)}
          onKeyDown={handleKeyDown}
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={isOpen && shown[activeIndex] ? `${inputId}-option-${activeIndex}` : undefined}
          autoComplete="off"
          maxLength={100}
          helperText={helperText}
          error={error}
        />
      )}
      {chips.length > 0 && (
        <ul className="multi-search__chips" aria-label={chipsLabel || (label ? `${label}: elegidos` : "Elegidos")}>
          {chips.map((chip) => (
            <li key={chip.value} className={`multi-search__chip ${chip.invalid ? "is-invalid" : ""}`}>
              {chip.icon && <span className="multi-search__chip-icon" aria-hidden="true">{chip.icon}</span>}
              <span className="multi-search__chip-label">{chip.label}</span>
              {chip.meta && <small>{chip.meta}</small>}
              {!readOnly && (
                <button type="button" aria-label={`Quitar ${chip.label}`} onClick={() => remove(chip.value)}>
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {isOpen && !readOnly && ReactDOM.createPortal(menu, document.body)}
    </div>
  );
}
