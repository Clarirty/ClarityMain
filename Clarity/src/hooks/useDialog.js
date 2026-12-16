import { useEffect, useRef } from "react";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

// Capas abiertas (la última es la de arriba): solo ella responde a Escape y el scroll de la
// página se libera cuando se cierra la última, no la primera.
const stack = [];
let previousOverflow = "";

/**
 * Comportamiento común de modales y paneles: bloqueo de scroll con contador, Escape (solo la
 * capa superior), foco atrapado dentro y devuelto al elemento que abrió el diálogo.
 * Con `closeOnEscape: false` Escape no cierra (por ejemplo mientras se guarda).
 * Devuelve la referencia que va en el contenedor del diálogo.
 */
export function useDialog(isOpen, onClose, { closeOnEscape = true } = {}) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  const escapeRef = useRef(closeOnEscape);
  useEffect(() => {
    closeRef.current = onClose;
    escapeRef.current = closeOnEscape;
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    const layer = {};
    if (stack.length === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    stack.push(layer);

    const opener = document.activeElement;
    const node = ref.current;
    if (node && !node.contains(document.activeElement)) {
      (node.querySelector(FOCUSABLE) || node).focus({ preventScroll: true });
    }

    const handleKeyDown = (event) => {
      if (stack[stack.length - 1] !== layer || event.defaultPrevented) return;
      if (event.key === "Escape") {
        if (!escapeRef.current) return;
        event.preventDefault();
        closeRef.current?.();
      } else if (event.key === "Tab" && node) {
        const items = [...node.querySelectorAll(FOCUSABLE)];
        if (items.length === 0) {
          event.preventDefault();
        } else if (event.shiftKey && (document.activeElement === items[0] || document.activeElement === node)) {
          event.preventDefault();
          items[items.length - 1].focus();
        } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
          event.preventDefault();
          items[0].focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      stack.splice(stack.indexOf(layer), 1);
      if (stack.length === 0) document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [isOpen]);

  return ref;
}
