import { useEffect, useState } from "react";
import * as api from "../services/banksApi";
import { pendingPositionKeys, summarizeGenerate } from "../utils/bankLabels";
import { startPolling } from "../utils/polling";
import { useBankWorkspace } from "./useBankWorkspace";

const NO_DATA = { companyId: null, overview: null, queue: null, error: null };

/**
 * Pestaña "Por cargo": la empresa elegida con su planta, la cola y el banco abierto, refrescados solos mientras algo se
 * genera. Cada acción pide al servidor y vuelve a leer; los avisos de error salen del propio servidor.
 */
export function useBanks(companies) {
  const workspace = useBankWorkspace();
  const { act, reloads } = workspace;
  const [pickedCompanyId, setPickedCompanyId] = useState("");
  const [snapshot, setSnapshot] = useState(NO_DATA);

  // Con una sola empresa no hay nada que elegir.
  const companyId = pickedCompanyId || (companies.length === 1 ? companies[0].id : "");
  const current = snapshot.companyId === companyId ? snapshot : NO_DATA;

  useEffect(() => {
    if (!companyId) return undefined;
    return startPolling(async isCancelled => {
      try {
        const [overview, queue] = await Promise.all([api.getOverview(companyId), api.getQueue(companyId)]);
        if (!isCancelled()) setSnapshot({ companyId, overview, queue, error: null });
        return overview.queue.pending > 0;
      } catch (error) {
        if (!isCancelled()) setSnapshot(previous => ({ ...(previous.companyId === companyId ? previous : NO_DATA), companyId, error: error.message || "No pudimos cargar los cargos de la empresa." }));
        return false;
      }
    });
  }, [companyId, reloads]);

  const generate = positionKeys => act("generate", () => api.generateBanks(companyId, positionKeys), summarizeGenerate);

  return {
    ...workspace,
    companyId, setCompanyId: setPickedCompanyId,
    overview: current.overview, queue: current.queue, error: current.error, isLoading: Boolean(companyId) && !current.overview && !current.error,
    generate, generatePending: () => generate(pendingPositionKeys(current.overview)),
    saveSkills: (positionName, skillIds) => act(`skills:${positionName}`, () => api.approvePositionSkills(positionName, skillIds), "Competencias guardadas. Los bancos nuevos de este cargo las usarán."),
    setAutoPublish: (enabled, reason) => act("auto-publish", () => api.setAutoPublish(companyId, { enabled, reason }), enabled ? "Publicación automática reanudada." : "Publicación automática pausada."),
  };
}
