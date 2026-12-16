import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "./Pagination.css";

/**
 * Pagination — paginador simple para tablas del panel admin.
 *
 * @param {number} page       - Página actual (base 1)
 * @param {number} pageCount  - Total de páginas
 * @param {number} totalItems - Total de filas (sin paginar)
 * @param {number} pageSize   - Filas por página
 * @param {Function} onPageChange
 */
const Pagination = ({ page, pageCount, totalItems, pageSize, onPageChange }) => {
  if (pageCount <= 1) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);

  return (
    <div className="pagination-bar">
      <span className="pagination-summary">
        Mostrando {from}–{to} de {totalItems}
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="pagination-btn"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Página anterior"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="pagination-page">
          Página {page} de {pageCount}
        </span>
        <button
          type="button"
          className="pagination-btn"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          aria-label="Página siguiente"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
};

export default Pagination;
