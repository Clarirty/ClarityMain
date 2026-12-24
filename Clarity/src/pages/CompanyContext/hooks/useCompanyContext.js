import { useCallback, useEffect, useState } from "react";

/**
 * Carga la información de la empresa con `fetcher` (propia o, como Developer,
 * por organización). `context` es `undefined` mientras carga, `null` si la
 * empresa todavía no la completó. `reload` vuelve a pedirla.
 */
export function useCompanyContext(fetcher) {
  const [context, setContext] = useState(undefined);
  const [error, setError] = useState(null);

  const reload = useCallback(() => {
    let cancelled = false;
    fetcher()
      .then((data) => { if (!cancelled) { setContext(data); setError(null); } })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [fetcher]);

  useEffect(() => reload(), [reload]);

  return { context, error, reload };
}
