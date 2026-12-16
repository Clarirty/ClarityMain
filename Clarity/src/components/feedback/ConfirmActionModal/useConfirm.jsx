import React, { useCallback, useRef, useState } from "react";
import ConfirmActionModal from "./ConfirmActionModal";

/**
 * useConfirm — reemplazo de `window.confirm` con el modal del sistema de
 * diseño. Se usa con `await`:
 *
 *   const { confirm, confirmDialog } = useConfirm();
 *   if (!(await confirm({ title, description, confirmLabel, tone: "danger" }))) return;
 *   ...
 *   return <>{...}{confirmDialog}</>;
 *
 * `confirm` resuelve `true` al confirmar y `false` al cancelar o cerrar.
 */
export function useConfirm() {
  const [options, setOptions] = useState(null);
  const resolverRef = useRef(null);

  const settle = useCallback((value) => {
    resolverRef.current?.(value);
    resolverRef.current = null;
    setOptions(null);
  }, []);

  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        resolverRef.current = resolve;
        setOptions(opts);
      }),
    []
  );

  const confirmDialog = (
    <ConfirmActionModal
      isOpen={Boolean(options)}
      onClose={() => settle(false)}
      onConfirm={() => settle(true)}
      {...options}
    />
  );

  return { confirm, confirmDialog };
}
