import React from "react";
import Skeleton from "./Skeleton";

/** Carga de una lista o tabla: filas grises con el nombre de lo que se espera para el lector de pantalla. */
const RowsSkeleton = ({ label = "Cargando…", rows = 6 }) => (
  <div className="rows-skeleton" role="status" aria-label={label}>
    {Array.from({ length: rows }, (_, index) => <Skeleton key={index} height={36} />)}
  </div>
);

export default RowsSkeleton;
