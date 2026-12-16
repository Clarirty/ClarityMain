import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom";
import Input from "../Input/Input";
import "../Select/Select.css";

/** Minúsculas y sin tildes, para que "bogota" encuentre "Bogotá". */
const normalize = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Primero las opciones que empiezan por lo escrito y luego las que lo contienen. */
function findMatches(options, query, limit) {
  const needle = normalize(query);
  if (!needle) return [];

  const keyed = options.map((option) => ({ option, key: normalize(option) }));
  const starts = keyed.filter(({ key }) => key.startsWith(needle));
  const contains = keyed.filter(({ key }) => !key.startsWith(needle) && key.includes(needle));
  return [...starts, ...contains].slice(0, limit).map(({ option }) => option);
}

/**
 * SearchSelect — campo de texto que filtra una lista mientras se escribe y solo
 * acepta una opción de ella (no texto libre). Para listas largas que no
 * conviene desplegar completas (ciudades, por ejemplo). El filtrado es local e
 * inmediato; quien lo use trae la lista una vez. Reutiliza `Input` y los
 * estilos del menú de `Select`.
 *
 * `value` es la opción elegida, o "" si no hay ninguna: mientras se escribe sin
 * elegir, `onChange("")`, así quien lo use nunca guarda un texto que no está en
 * la lista.
 *
 * @param {string[]} options - Todas las opciones posibles
 * @param {string} value - Opción elegida
 * @param {(value: string) => void} onChange
 * @param {number} [limit] - Máximo de resultados en el menú
 */
const SearchSelect = ({ options, value, onChange, limit = 8, noResultsText = "No encontramos resultados.", error, ...inputProps }) => {
  const [query, setQuery] = useState(value ?? "");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
  const inputRef = useRef(null);

  const matches = isOpen ? findMatches(options, query, limit) : [];

  const measure = () => {
    const rect = inputRef.current?.getBoundingClientRect();
    if (rect) setCoords({ top: rect.bottom, left: rect.left, width: rect.width });
  };

  // El menú es `position: fixed`: si la página o el modal se desplazan, hay que recolocarlo.
  useEffect(() => {
    if (!isOpen) return undefined;
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [isOpen]);

  const handleChange = (e) => {
    const text = e.target.value;
    setQuery(text);
    setActiveIndex(0);
    if (value) onChange("");
    measure();
    setIsOpen(text.trim().length > 0);
  };

  const choose = (option) => {
    setQuery(option);
    setIsOpen(false);
    onChange(option);
  };

  const handleKeyDown = (e) => {
    if (!isOpen) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (e.key === "Enter" && matches[activeIndex]) {
      e.preventDefault();
      choose(matches[activeIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const needsPick = query.trim() && !value && !isOpen;

  const menu = (
    <ul className="select-dropdown" role="listbox" style={{ position: "fixed", top: `${coords.top + 8}px`, left: `${coords.left}px`, width: `${coords.width}px`, zIndex: 9999 }}>
      {matches.length === 0 ? (
        <li className="select-option select-option--empty">{noResultsText}</li>
      ) : (
        matches.map((option, index) => (
          <li
            key={option}
            role="option"
            aria-selected={option === value}
            className={["select-option", index === activeIndex && "select-option--active", option === value && "select-option--selected"].filter(Boolean).join(" ")}
            // mousedown (no click): evita que el campo pierda el foco antes de elegir.
            onMouseDown={(e) => {
              e.preventDefault();
              choose(option);
            }}
            onMouseEnter={() => setActiveIndex(index)}
          >
            {option}
          </li>
        ))
      )}
    </ul>
  );

  return (
    <>
      <Input
        {...inputProps}
        ref={inputRef}
        value={query}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => setIsOpen(false)}
        role="combobox"
        aria-expanded={isOpen}
        aria-autocomplete="list"
        autoComplete="off"
        error={error || (needsPick ? "Elige una opción de la lista." : undefined)}
      />
      {isOpen && ReactDOM.createPortal(menu, document.body)}
    </>
  );
};

export default SearchSelect;
