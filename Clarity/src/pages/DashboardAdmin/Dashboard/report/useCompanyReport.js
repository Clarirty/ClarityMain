import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/apiRequest';

/**
 * Informe de gestión de la empresa. Mientras llegan datos nuevos (por un cambio
 * de filtro) se sigue mostrando el informe anterior, atenuado: así las gráficas
 * no parpadean ni saltan de tamaño. `group` limita el informe a los integrantes de un grupo de la empresa.
 */
export function useCompanyReport({ person, cargo, area, group = '' }) {
  const [attempt, setAttempt] = useState(0);
  const key = `${person}|${cargo}|${area}|${group}|${attempt}`;
  const [state, setState] = useState({ key: null, report: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(Object.entries({ person, cargo, area, group }).filter(([, value]) => value));
    apiRequest(`/learning-insights/company-report?${params}`, { signal: controller.signal })
      .then(report => setState({ key, report, error: null }))
      .catch(error => { if (error.name !== 'AbortError') setState(previous => ({ key, report: previous.report, error })); });
    return () => controller.abort();
  }, [key, person, cargo, area, group]);

  const retry = useCallback(() => setAttempt(value => value + 1), []);
  return { report: state.report, error: state.error, loading: state.key !== key, retry };
}
