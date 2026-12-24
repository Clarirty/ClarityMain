import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/apiRequest";

/** Cargos, equipo y grupos de la empresa, para las cifras y la tabla de «Empresa». */
export function useCompanyStructure() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ positions: null, members: null, groups: null, error: null });

  useEffect(() => {
    const controller = new AbortController();
    const get = (path) => apiRequest(path, { signal: controller.signal });
    Promise.all([get("/company-profile/positions"), get("/company-profile/team"), get("/company-profile/groups")])
      .then(([positions, team, groups]) => setState({ positions: positions.positions || [], members: team.members || [], groups: groups.groups || [], error: null }))
      .catch((error) => { if (error.name !== "AbortError") setState((previous) => ({ ...previous, error })); });
    return () => controller.abort();
  }, [attempt]);

  return { ...state, retry: () => { setState((previous) => ({ ...previous, error: null })); setAttempt((value) => value + 1); } };
}
