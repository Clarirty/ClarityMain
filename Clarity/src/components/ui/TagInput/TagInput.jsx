import React, { useState, useRef, useEffect } from "react";
import { X } from "lucide-react";
import "../../form/Select/Select.css";
import "./TagInput.css";

/**
 * TagInput — Campo estandarizado para gestionar habilidades/competencias como fichas (chips).
 * Muestra etiquetas nítidas de alto contraste y un menú desplegable limpio de habilidades.
 *
 * @param {string}   label       - Etiqueta del campo
 * @param {string[]} value       - Array de tags actuales
 * @param {Function} onChange    - Callback con el nuevo array de tags
 * @param {string}   placeholder - Placeholder del input
 * @param {string[]} suggestions - Sugerencias de la taxonomía
 * @param {number}   maxTags     - Límite máximo de tags (default 10)
 * @param {string}   hint        - Mensaje de ayuda inferior
 */
const TagInput = ({
  label,
  value = [],
  onChange,
  placeholder = "Haz clic o escribe para seleccionar habilidades...",
  suggestions = [],
  maxTags = 10,
  hint,
  allowCustom = true,
}) => {
  const [inputValue, setInputValue] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef(null);
  const containerRef = useRef(null);

  // Sugerencias filtradas para el desplegable (dropdown)
  const filteredSuggestions = suggestions.filter((s) => {
    const isAlreadySelected = (value || []).some(
      (v) => v.toLowerCase() === s.toLowerCase()
    );
    if (isAlreadySelected) return false;
    if (!inputValue.trim()) return true;
    return s.toLowerCase().includes(inputValue.toLowerCase());
  });

  const addTag = (tag) => {
    const trimmed = tag.trim();
    if (!allowCustom && !suggestions.includes(trimmed)) return;
    if (!trimmed || value.some((v) => v.toLowerCase() === trimmed.toLowerCase()) || value.length >= maxTags) return;
    onChange([...value, trimmed]);
    setInputValue("");
    setShowSuggestions(false);
    inputRef.current?.focus();
  };

  const removeTag = (tagToRemove) => {
    onChange(value.filter((t) => t !== tagToRemove));
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(inputValue);
    }
    if (e.key === "Backspace" && !inputValue && value.length > 0) {
      removeTag(value[value.length - 1]);
    }
    if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isAtLimit = value.length >= maxTags;

  return (
    <div className="tag-input-wrapper" ref={containerRef}>
      {label && (
        <label className="tag-input-label">
          {label}
          {maxTags && (
            <span className="tag-input-counter">
              {value.length}/{maxTags} seleccionadas
            </span>
          )}
        </label>
      )}

      {/* Contenedor Principal de Fichas (Chips) */}
      <div
        className="tag-input-field"
        onClick={() => !isAtLimit && inputRef.current?.focus()}
        role="group"
        aria-label={label}
      >
        {value.map((tag) => (
          <span key={tag} className="tag-chip" role="listitem">
            {tag}
            <button
              type="button"
              className="tag-chip__remove"
              onClick={(e) => {
                e.stopPropagation();
                removeTag(tag);
              }}
              aria-label={`Eliminar ${tag}`}
            >
              <X size={12} />
            </button>
          </span>
        ))}

        {!isAtLimit && (
          <input
            ref={inputRef}
            type="text"
            className="tag-input-text"
            value={inputValue}
            placeholder={value.length === 0 ? placeholder : "Añadir otra..."}
            onChange={(e) => {
              setInputValue(e.target.value);
              setShowSuggestions(true);
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => setShowSuggestions(true)}
            aria-label={placeholder}
            aria-autocomplete="list"
          />
        )}
      </div>

      {/* Dropdown Flotante de Sugerencias Al Escribir o Dar Foco */}
      {showSuggestions && filteredSuggestions.length > 0 && (
        <ul className="select-dropdown tag-suggestions" role="listbox" aria-label={label || placeholder}>
          {filteredSuggestions.map((s) => (
            <li
              key={s}
              role="option"
              aria-selected={false}
              className="select-option"
              onMouseDown={(e) => {
                e.preventDefault();
                addTag(s);
              }}
            >
              {s}
            </li>
          ))}
        </ul>
      )}

      {hint && !isAtLimit && <p className="tag-input-hint">{hint}</p>}

      {isAtLimit && (
        <p className="tag-input-hint" style={{ color: "var(--danger-fg, var(--red-500))" }}>
          Límite máximo de {maxTags} competencias alcanzado.
        </p>
      )}
    </div>
  );
};

export default TagInput;
