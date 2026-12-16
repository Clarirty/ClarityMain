import React from "react";
import "./DataTable.css";

/**
 * DataTable — tabla de datos del panel (cabecera en mayúsculas, filas con borde, scroll horizontal en pantallas estrechas).
 * Una sola definición para las listas de empresas, usuarios, proveedores y administradores.
 *
 * Clases de celda disponibles: `col-name` (negrita), `col-muted` (texto secundario) y `col-actions` (alineada a la derecha).
 *
 * @param {boolean} clickable - Las filas abren un detalle: cursor de mano y resaltado al enfocar con teclado
 */
const DataTable = ({ clickable = false, className = "", children }) => (
  <div className="data-table-container">
    <table className={["data-table", clickable && "data-table--clickable", className].filter(Boolean).join(" ")}>{children}</table>
  </div>
);

/**
 * DataToolbar — barra sobre una tabla: el primer hijo (buscador) crece, el resto (filtros, botón principal) queda a la derecha.
 */
export const DataToolbar = ({ className = "", children }) => (
  <div className={["data-toolbar", className].filter(Boolean).join(" ")}>{children}</div>
);

export default DataTable;
