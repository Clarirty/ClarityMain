import React from "react";
import { Search } from "lucide-react";
import { Input, Select } from "../";
import "./FilterBar.css";

/**
 * FilterBar — Componente global para estandarizar las barras de búsqueda y filtrado.
 * 
 * @param {Object} search - Props para el input de búsqueda { placeholder, value, onChange }
 * @param {Object} pills  - Props para el control segmentado { options, value, onChange }
 * @param {Array}  selects - Lista de selectores { placeholder, options, value, onChange }
 * @param {Object} sort   - Props para ordenamiento { value, onChange, options }
 */
const FilterBar = ({ search, pills, selects = [], sort, className = "" }) => {
  const hasPills = pills && pills.options && pills.options.length > 0;

  return (
    <div className={`filter-bar-container ${className}`}>
      {/* Fila Principal: Búsqueda + Filtros Desplegables + Ordenamiento */}
      <div className="filter-bar__row">
        {search && (
          <div className="filter-bar__search">
            <Input 
              iconLeft={<Search size={16} aria-hidden="true" />}
              placeholder={search.placeholder || "Buscar..."} 
              aria-label={search.label || search.placeholder || 'Buscar'}
              value={search.value}
              onChange={(e) => search.onChange(e.target.value)}
              fullWidth
            />
          </div>
        )}
        
        {hasPills && (
          <div className="filter-bar__pills">
            {pills.options.map((opt) => {
              const label = typeof opt === 'string' ? opt : opt.label;
              const val = typeof opt === 'string' ? opt : opt.value;
              return (
                <button 
                  key={val} 
                  className={`filter-pill ${pills.value === val ? 'active' : ''}`}
                  onClick={() => pills.onChange(val)}
                  type="button"
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {!hasPills && selects.length > 0 && (
          <div className="filter-bar__selects-group">
            {selects.map((sel, idx) => {
              const normalizedOptions = [
                { value: "", label: sel.placeholder || "Todos" },
                ...sel.options.map(opt => typeof opt === 'string' ? { value: opt, label: opt } : opt)
              ];

              return (
                <Select
                  key={idx}
                  options={normalizedOptions}
                  value={sel.value}
                  onChange={(val) => sel.onChange(val)}
                  placeholder={sel.placeholder || "Todos"}
                  className="filter-bar-select"
                />
              );
            })}
          </div>
        )}

        {!hasPills && sort && (
          <div className="filter-bar__sort-group">
            <Select 
              options={sort.options || [
                { value: "newest", label: "Más recientes" },
                { value: "oldest", label: "Más antiguos" }
              ]}
              value={sort.value}
              onChange={(val) => sort.onChange(val)}
              placeholder="Ordenar por..."
              className="filter-bar-sort-select"
            />
          </div>
        )}
      </div>

      {/* Fila Secundaria (Solo si hay pills para no sobrecargar la fila principal) */}
      {hasPills && (selects.length > 0 || sort) && (
        <div className="filter-bar__row filter-bar__row--secondary">
          <div className="filter-bar__selects-group">
            {selects.map((sel, idx) => {
              const normalizedOptions = [
                { value: "", label: sel.placeholder || "Todos" },
                ...sel.options.map(opt => typeof opt === 'string' ? { value: opt, label: opt } : opt)
              ];

              return (
                <Select
                  key={idx}
                  options={normalizedOptions}
                  value={sel.value}
                  onChange={(val) => sel.onChange(val)}
                  placeholder={sel.placeholder || "Todos"}
                  className="filter-bar-select"
                />
              );
            })}
          </div>

          {sort && (
            <div className="filter-bar__sort-group">
              <Select 
                options={sort.options || [
                  { value: "newest", label: "Más recientes" },
                  { value: "oldest", label: "Más antiguos" }
                ]}
                value={sort.value}
                onChange={(val) => sort.onChange(val)}
                placeholder="Ordenar por..."
                className="filter-bar-sort-select"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default FilterBar;
