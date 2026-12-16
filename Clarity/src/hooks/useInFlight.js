import { useCallback, useRef, useState } from "react";

/**
 * Evita que una acción se ejecute dos veces a la vez (doble clic, Enter repetido).
 * `run(fn, key)` ignora la llamada si ya hay una con la misma clave en curso: el bloqueo es
 * síncrono (una referencia), no depende de que React haya vuelto a dibujar. `busy` sirve para
 * deshabilitar botones y `isBusy(key)` para filas individuales. Devuelve lo que devuelve `fn`,
 * o `undefined` si la llamada se ignoró.
 */
export function useInFlight() {
  const active = useRef(new Set());
  const [count, setCount] = useState(0);

  const run = useCallback(async (fn, key = "default") => {
    if (active.current.has(key)) return undefined;
    active.current.add(key);
    setCount(active.current.size);
    try {
      return await fn();
    } finally {
      active.current.delete(key);
      setCount(active.current.size);
    }
  }, []);

  const isBusy = useCallback((key = "default") => active.current.has(key), []);

  return { run, busy: count > 0, isBusy };
}
