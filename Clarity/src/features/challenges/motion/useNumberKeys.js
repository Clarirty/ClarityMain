import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Atajos de teclado de los desafíos: los números 1–9 eligen una opción y Enter continúa. Solo actúan cuando
 * `enabled` y nunca mientras la persona escribe en un campo de texto.
 *
 * @param {{ enabled: boolean, count: number, onPick?: (index: number) => void, onEnter?: () => void }} options
 */
export function useNumberKeys({ enabled, count, onPick, onEnter }) {
  const handlers = useRef({ onPick, onEnter, count });
  useLayoutEffect(() => {
    handlers.current = { onPick, onEnter, count };
  });

  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const { onPick: pick, onEnter: enter, count: total } = handlers.current;
      const number = Number(event.key);
      if (pick && Number.isInteger(number) && number >= 1 && number <= total) {
        event.preventDefault();
        pick(number - 1);
      } else if (enter && event.key === "Enter" && !(target instanceof HTMLButtonElement)) {
        // Sobre un botón, Enter ya hace clic en ese botón.
        event.preventDefault();
        enter();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
