import React, { useState, useCallback, useMemo, useRef } from "react";
import { ToastContext } from "./useToast";
import "./Toast.css";

/**
 * ToastProvider — Proveedor de contexto para notificaciones globales (toasts).
 * Debe envolver la raíz de la aplicación para que useToast funcione en cualquier componente.
 */
export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  // Contador y no la hora: dos avisos en el mismo milisegundo compartían identificador.
  const lastId = useRef(0);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (message, type = "info", duration = 5000) => {
      lastId.current += 1;
      const id = lastId.current;
      setToasts((prev) => [...prev, { id, message, type }]);

      setTimeout(() => {
        removeToast(id);
      }, duration);
    },
    [removeToast]
  );

  // Memoizado: sin esto, cada render del provider (por ejemplo, al agregar un
  // toast) crea un objeto nuevo, y cualquier efecto que lo tenga en sus
  // dependencias (como el que lee `?error=` en Login.jsx) se vuelve a
  // disparar apenas cambia — si ese efecto a su vez llama a `toast.error()`,
  // eso agrega OTRO toast, cambia la referencia de nuevo, y así indefinidamente
  // ("Maximum update depth exceeded").
  const toast = useMemo(
    () => ({
      success: (msg, dur) => addToast(msg, "success", dur),
      error: (msg, dur) => addToast(msg, "error", dur),
      info: (msg, dur) => addToast(msg, "info", dur),
      warning: (msg, dur) => addToast(msg, "warning", dur),
    }),
    [addToast]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* La región existe siempre (aunque esté vacía): los lectores de pantalla anuncian lo que se agrega a una región ya presente. */}
      <div className="toast-container" aria-live="polite" aria-relevant="additions">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.type}`} role={t.type === "error" ? "alert" : "status"}>
            <span className="toast-icon" aria-hidden="true">
              {t.type === "success" && "✓"}
              {t.type === "error" && "✕"}
              {t.type === "info" && "i"}
              {t.type === "warning" && "!"}
            </span>
            <p className="toast-message">{t.message}</p>
            <button type="button" className="toast-close" aria-label="Cerrar aviso" onClick={() => removeToast(t.id)}>
              <span aria-hidden="true">✕</span>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
