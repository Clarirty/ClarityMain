import { useEffect, useState } from "react";

/**
 * Transiciones de los desafíos: los elementos nuevos (mensajes, comentarios, resultados) aparecen uno a uno, con
 * una pausa y, si corresponde, el indicador de "escribiendo…". Así nada salta de golpe.
 */

/** Sin animaciones si la persona las desactivó en su sistema (o el navegador no sabe decirlo). */
export const prefersReducedMotion = () => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
};

/** Se lee una vez por componente: si la persona cambia la preferencia, aplica al abrir el siguiente ejercicio. */
export const useReducedMotion = () => useState(prefersReducedMotion)[0];

/** Cuánto "escribe" un personaje antes de que aparezca su mensaje. */
export const TYPING_MS = 1000;

/**
 * Muestra `items` uno a uno. Cada elemento puede esperar antes de aparecer (`delay`, en ms); mientras espera,
 * `waiting` es ese elemento (para dibujar "escribiendo…" si trae `typing`). Los que no esperan aparecen junto con
 * el anterior, sin parpadeo. Si la lista se acorta (repetir el ejercicio), la cuenta vuelve a empezar.
 *
 * @param {{ key: string, delay?: number, typing?: boolean }[]} items
 * @param {{ startAt?: number }} options - Cuántos se muestran de una vez al montar (por defecto, todos).
 * @returns {{ shown: number, waiting: object|null, done: boolean, reduced: boolean }}
 */
export function useReveal(items, { startAt = items.length } = {}) {
  const reduced = useReducedMotion();
  const total = items.length;
  const [shown, setShown] = useState(() => Math.min(startAt, total));

  // La lista se acortó: se vuelve a revelar desde el principio (ajuste durante el render, sin efecto).
  if (!reduced && total < shown) setShown(0);

  // Los que no esperan se muestran de inmediato, junto con el último que apareció.
  let visible = reduced ? total : Math.min(shown, total);
  while (visible < total && !items[visible].delay) visible += 1;

  const next = visible < total ? items[visible] : null;
  const nextKey = next?.key;
  const nextDelay = next?.delay || 0;
  useEffect(() => {
    if (!nextKey) return undefined;
    const timer = setTimeout(() => setShown(visible + 1), nextDelay);
    return () => clearTimeout(timer);
  }, [visible, nextKey, nextDelay]);

  return { shown: visible, waiting: next, done: visible >= total, reduced };
}

/** Baja un contenedor con scroll hasta el final (suave si hay animaciones). */
export const scrollToEnd = (element, reduced) => {
  if (!element) return;
  if (typeof element.scrollTo === "function") element.scrollTo({ top: element.scrollHeight, behavior: reduced ? "auto" : "smooth" });
  else element.scrollTop = element.scrollHeight;
};

/**
 * Desplaza un contenedor con scroll propio (la hoja, el tablero) para que `selector` quede a la vista, sin mover
 * la página. Útil en pantallas angostas, donde la celda o la tarjeta marcada puede quedar fuera.
 */
export const revealInside = (container, selector, reduced) => {
  const target = container?.querySelector(selector);
  if (!target || typeof container.scrollTo !== "function") return;
  const box = container.getBoundingClientRect();
  const item = target.getBoundingClientRect();
  const margin = 48;
  let left = container.scrollLeft;
  let top = container.scrollTop;
  if (item.left < box.left + margin) left -= box.left + margin - item.left;
  else if (item.right > box.right - 8) left += item.right - box.right + 8;
  if (item.top < box.top + margin) top -= box.top + margin - item.top;
  else if (item.bottom > box.bottom - 8) top += item.bottom - box.bottom + 8;
  if (left !== container.scrollLeft || top !== container.scrollTop) {
    container.scrollTo({ left: Math.max(0, left), top: Math.max(0, top), behavior: reduced ? "auto" : "smooth" });
  }
};
