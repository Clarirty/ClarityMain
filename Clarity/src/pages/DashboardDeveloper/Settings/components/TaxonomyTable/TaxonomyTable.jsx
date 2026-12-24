import React, { useRef, useEffect } from "react";
import { Button } from "@/components/ui";
import { Checkbox } from "@/components/form";
import { Edit2, Trash2, X } from "lucide-react";
import "./TaxonomyTable.css";

/**
 * TaxonomyTable — Tabla de habilidades con selección bajo demanda.
 * Por defecto no muestra checkboxes. Al hacer doble clic en una fila o en el encabezado,
 * se activa el modo de selección y aparece un dock flotante inferior con la acción de eliminar.
 *
 * @param {Array} items              - Lista de habilidades a mostrar
 * @param {Array} selectedIds        - IDs actualmente seleccionados
 * @param {Function} onToggleSelect  - Conmuta la selección de un item
 * @param {Function} onSelectAll     - Selecciona todos los items visibles
 * @param {Function} onDeselectAll   - Limpia la selección y oculta los checkboxes
 * @param {Function} onBulkDelete    - Dispara la acción de eliminación masiva
 * @param {Function} onEdit          - Abre el modal de edición para un item
 * @param {Function} onDelete        - Abre la confirmación de eliminación individual
 */
const TaxonomyTable = ({
  items = [],
  selectedIds = [],
  onToggleSelect,
  onSelectAll,
  onDeselectAll,
  onBulkDelete,
  onEdit,
  onDelete,
}) => {
  const headerCheckboxRef = useRef(null);
  const isSelectionActive = selectedIds.length > 0;
  const isAllSelected = items.length > 0 && items.every((i) => selectedIds.includes(i.id));
  const isSomeSelected = isSelectionActive && !isAllSelected;

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = isSomeSelected;
    }
  }, [isSomeSelected]);

  // Tecla Escape para cancelar selección de forma inmediata
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isSelectionActive && onDeselectAll) {
        onDeselectAll();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSelectionActive, onDeselectAll]);

  // Doble clic en encabezado: selecciona todo y activa modo selección
  const handleHeaderDoubleClick = (e) => {
    e.preventDefault();
    if (onSelectAll) onSelectAll();
  };

  // Doble clic en fila: activa selección para esa fila
  const handleRowDoubleClick = (e, item) => {
    e.preventDefault();
    if (onToggleSelect) onToggleSelect(item.id);
  };

  // Clic simple en fila durante modo de selección
  const handleRowClick = (e, item) => {
    if (isSelectionActive && !e.target.closest("button") && !e.target.closest(".taxonomy-checkbox")) {
      if (onToggleSelect) onToggleSelect(item.id);
    }
  };

  // Con teclado: Espacio sobre la fila (no sobre sus botones) conmuta la selección.
  const handleRowKeyDown = (e, item) => {
    if (e.target === e.currentTarget && e.key === " ") {
      e.preventDefault();
      if (onToggleSelect) onToggleSelect(item.id);
    }
  };

  const handleHeaderCheckboxChange = () => {
    if (isAllSelected) {
      if (onDeselectAll) onDeselectAll();
    } else {
      if (onSelectAll) onSelectAll();
    }
  };

  if (!items || items.length === 0) {
    return (
      <div className="taxonomy-empty">
        <p>No se encontraron registros en la taxonomía con los filtros aplicados.</p>
      </div>
    );
  }

  return (
    <div className="taxonomy-table-wrapper">
      {/* Dock Flotante Elegante de Acciones — visible exclusivamente al seleccionar */}
      {isSelectionActive && (
        <aside className="taxonomy-floating-dock" aria-label="Acciones de selección masiva">
          <div className="dock-count-badge">
            <span className="dock-pulse-dot" />
            <span>
              <strong>{selectedIds.length}</strong> {selectedIds.length === 1 ? "seleccionada" : "seleccionadas"}
            </span>
          </div>

          <div className="dock-separator" />

          <div className="dock-actions">
            {!isAllSelected && (
              <button
                type="button"
                className="dock-action-btn dock-action-btn--ghost"
                onClick={onSelectAll}
              >
                Seleccionar todas ({items.length})
              </button>
            )}

            <button
              type="button"
              className="dock-action-btn dock-action-btn--ghost"
              onClick={onDeselectAll}
              title="Cancelar selección (Esc)"
            >
              <X size={15} /> Cancelar
            </button>

            <button
              type="button"
              className="dock-action-btn dock-action-btn--danger"
              onClick={onBulkDelete}
            >
              <Trash2 size={15} /> Eliminar ({selectedIds.length})
            </button>
          </div>
        </aside>
      )}

      {/* Contenedor de la Tabla */}
      <div className="taxonomy-table-container">
        <table className="taxonomy-table">
          <thead onDoubleClick={handleHeaderDoubleClick} title="Doble clic para seleccionar todas">
            <tr>
              {/* Columna de Checkbox — se revela solo en modo selección */}
              {isSelectionActive && (
                <th className="col-checkbox">
                  <div className="checkbox-wrapper">
                    <Checkbox
                      ref={headerCheckboxRef}
                      checked={isAllSelected}
                      onChange={handleHeaderCheckboxChange}
                      aria-label="Seleccionar todas las habilidades"
                    />
                  </div>
                </th>
              )}
              <th className="taxonomy-table__col-category">Categoría</th>
              <th className="taxonomy-table__col-subcategory">Subcategoría</th>
              <th className="taxonomy-table__col-skill">Habilidad</th>
              <th>Descripción</th>
              <th className="taxonomy-table__col-actions">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const isSelected = selectedIds.includes(item.id);

              return (
                <tr
                  key={item.id}
                  className={`${isSelected ? "is-selected-row" : ""} ${
                    isSelectionActive ? "is-selection-mode" : ""
                  }`}
                  tabIndex={0}
                  onClick={(e) => handleRowClick(e, item)}
                  onDoubleClick={(e) => handleRowDoubleClick(e, item)}
                  onKeyDown={(e) => handleRowKeyDown(e, item)}
                  title={
                    isSelectionActive
                      ? "Clic o Espacio para conmutar la selección"
                      : "Doble clic o Espacio para seleccionar"
                  }
                >
                  {/* Celda de Checkbox */}
                  {isSelectionActive && (
                    <td className="col-checkbox">
                      <div className="checkbox-wrapper" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onChange={() => onToggleSelect && onToggleSelect(item.id)}
                          aria-label={`Seleccionar ${item.skill}`}
                        />
                      </div>
                    </td>
                  )}

                  {/* Categoría */}
                  <td>
                    <span className="taxonomy-category">{item.category}</span>
                  </td>

                  {/* Subcategoría */}
                  <td>
                    <span className="taxonomy-subcategory">
                      {item.subcategory}
                    </span>
                  </td>

                  {/* Habilidad */}
                  <td>
                    <strong className="taxonomy-skill-title">
                      {item.skill}
                    </strong>
                  </td>

                  {/* Descripción */}
                  <td>
                    <p className="taxonomy-description">
                      {item.description}
                    </p>
                  </td>

                  {/* Acciones Individuales */}
                  <td className="taxonomy-table__col-actions">
                    <div className="taxonomy-table__actions" onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onEdit(item)}
                        title="Editar habilidad"
                        aria-label={`Editar ${item.skill}`}
                      >
                        <Edit2 size={15} aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="taxonomy-table__delete"
                        onClick={() => onDelete(item)}
                        title="Eliminar habilidad"
                        aria-label={`Eliminar ${item.skill}`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default TaxonomyTable;
