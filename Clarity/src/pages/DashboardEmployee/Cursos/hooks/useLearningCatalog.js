import { useCallback, useEffect, useState } from 'react';
import { getLearningCatalog, getLearningTaxonomy } from '../services/coursesService';

export function useLearningCatalog() {
  const [state, setState] = useState({ courses: [], context: null, taxonomy: [], loading: true, hasLoaded: false, error: null });
  const reload = useCallback(async signal => {
    setState(previous => ({ ...previous, loading: true, error: null }));
    try {
      const [catalog, taxonomy] = await Promise.all([getLearningCatalog(signal), getLearningTaxonomy(signal)]);
      if (!signal?.aborted) setState({ ...catalog, taxonomy, loading: false, hasLoaded: true, error: null });
    } catch (error) {
      if (!signal?.aborted) setState(previous => error.status === 401 || error.status === 403
        ? { courses: [], context: null, learner: null, taxonomy: [], loading: false, hasLoaded: false, error }
        : { ...previous, loading: false, error });
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    reload(controller.signal);
    return () => controller.abort();
  }, [reload]);
  const acceptContext = useCallback(context => setState(previous => ({ ...previous, context })), []);
  return { ...state, reload, acceptContext };
}
