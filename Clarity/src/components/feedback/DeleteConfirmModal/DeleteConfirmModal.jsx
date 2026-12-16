import React from "react";
import { Modal } from "@/components/feedback";
import { Button } from "@/components/ui";

/**
 * DeleteConfirmModal — Modal de confirmación para eliminar elementos.
 *
 * @param {boolean} isOpen - Controla la visibilidad
 * @param {Function} onClose - Función para cerrar
 * @param {Function} onConfirm - Función para ejecutar la eliminación
 * @param {string} itemName - Nombre del elemento a eliminar para el mensaje
 * @param {boolean} isDeleting - Estado de carga durante la eliminación
 */
const DeleteConfirmModal = ({ isOpen, onClose, onConfirm, itemName, isDeleting, error }) => {
  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isDeleting}>
        Cancelar
      </Button>
      <Button 
        variant="primary" 
        onClick={onConfirm} 
        disabled={isDeleting}
        style={{ backgroundColor: "var(--danger)", color: "var(--white)", borderColor: "var(--danger)" }}
      >
        {isDeleting ? "Eliminando..." : "Sí, eliminar"}
      </Button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Confirmar Eliminación"
      size="sm"
      footer={footer}
      closeOnOverlay={!isDeleting}
      closeOnEscape={!isDeleting}
      hideClose={isDeleting}
    >
      <div style={{ padding: "16px 0", color: "var(--clr-text-main)" }}>
        <p style={{ margin: 0, fontSize: "1rem", lineHeight: "1.5" }}>
          ¿Estás seguro de que deseas eliminar <strong>{itemName}</strong>?
        </p>
        <p style={{ margin: "8px 0 0", fontSize: "0.875rem", color: "var(--clr-text-muted)" }}>
          Esta acción no se puede deshacer.
        </p>
        {error && <p role="alert" style={{ marginTop: '12px', color: 'var(--danger)' }}>{error}</p>}
      </div>
    </Modal>
  );
};

export default DeleteConfirmModal;
