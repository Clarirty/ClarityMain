import React, { Suspense } from "react";
import { Outlet } from "react-router-dom";

import Spinner from "../Spinner/Spinner";
import "./SuspendedOutlet.css";

/**
 * `Outlet` para el área de contenido de un panel cuyas páginas se cargan bajo
 * demanda. Mientras llega el código de la página se muestra un indicador solo
 * en ese espacio, así el menú lateral no desaparece al cambiar de sección.
 */
const SuspendedOutlet = () => (
  <Suspense
    fallback={
      <div className="suspended-outlet">
        <Spinner size="lg" />
      </div>
    }
  >
    <Outlet />
  </Suspense>
);

export default SuspendedOutlet;
