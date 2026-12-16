import { createContext, useContext } from "react";

export const ToastContext = createContext(null);

/**
 * Hook para invocar notificaciones toast.
 * @returns {{ success: Function, error: Function, info: Function, warning: Function }}
 */
export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast debe ser usado dentro de un ToastProvider");
  }
  return context;
};
