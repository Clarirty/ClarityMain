import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/feedback";
import { useInFlight } from "@/hooks/useInFlight";
import * as api from "../services/banksApi";

const NO_DETAIL = { id: null, data: null, error: null };

/**
 * Lo que necesita la vista de bancos: el banco abierto en el panel y las acciones sobre un banco
 * (retirar, regenerar, marcar una pregunta). Cada acción pide al servidor, avisa el resultado y vuelve a leer (`reloads` cambia).
 */
export function useBankWorkspace() {
  const toast = useToast();
  const { run, isBusy, busy } = useInFlight();
  const [reloads, setReloads] = useState(0);
  const [detailId, setDetailId] = useState(null);
  const [detailState, setDetailState] = useState(NO_DETAIL);
  const reload = useCallback(() => setReloads(count => count + 1), []);

  useEffect(() => {
    if (!detailId) return undefined;
    let cancelled = false;
    api.getBank(detailId)
      .then(data => { if (!cancelled) setDetailState({ id: detailId, data, error: null }); })
      .catch(error => { if (!cancelled) setDetailState({ id: detailId, data: null, error: error.message || "No pudimos cargar el banco." }); });
    return () => { cancelled = true; };
  }, [detailId, reloads]);

  const detail = detailState.id === detailId ? detailState : NO_DETAIL;

  /** Ejecuta una acción del servidor: avisa el resultado, vuelve a leer y devuelve si salió bien (para cerrar el diálogo). */
  const act = (key, action, successMessage) => run(async () => {
    try {
      const result = await action();
      const message = typeof successMessage === "function" ? successMessage(result) : successMessage;
      if (message) toast.success(message);
      reload();
      return true;
    } catch (error) {
      toast.error(error.message || "No pudimos completar la acción.");
      return false;
    }
  }, key);

  return {
    reloads, reload, busy, isBusy, act,
    detailId, openDetail: setDetailId, closeDetail: () => setDetailId(null), detail: detail.data, detailError: detail.error, isLoadingDetail: Boolean(detailId) && !detail.data && !detail.error,
    retire: (bankId, reason) => act(`retire:${bankId}`, () => api.retireBank(bankId, reason), "Banco retirado. Los exámenes ya entregados no cambian."),
    regenerate: (bankId, reason) => act(`regenerate:${bankId}`, () => api.regenerateBank(bankId, reason), "Se pidió generar el banco de nuevo."),
    flag: (questionId, reason) => act(`flag:${questionId}`, () => api.flagQuestion(questionId, reason), "Pregunta marcada para revisión."),
  };
}
