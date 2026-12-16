import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Al cambiar de ruta, la página nueva empieza arriba (el navegador conserva el scroll de la anterior en una
 * app de una sola página). Si la dirección trae un ancla (/#acceso) se va a esa sección. Es un salto directo.
 *
 * Solo actúa cuando cambia la ruta: un enlace a un ancla de la misma página (#metodo) lo resuelve el
 * navegador con el desplazamiento suave de global.css, y aquí no se debe interrumpir.
 */
const ScrollToTop = () => {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const { hash } = window.location;
    const target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (target) target.scrollIntoView({ behavior: "instant" });
    else window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  return null;
};

export default ScrollToTop;
