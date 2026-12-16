import React, { useState } from "react";
import { Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import { Input, SearchSelect } from "@/components/form";
import { useInFlight } from "@/hooks/useInFlight";

/**
 * Modal para agregar o editar un dato suelto de la empresa (sector,
 * ubicación…). Se remonta con `key` cada vez que se abre, así el
 * campo siempre arranca con el valor actual.
 *
 * Si el dato trae `options`, se elige de esa lista filtrando mientras se escribe
 * (no admite texto libre); si no, es un campo de texto.
 *
 * @param {{ label: string, value: string, placeholder?: string, options?: string[] } | null} field - null = cerrado
 * @param {(value: string) => Promise<void>} onSave - debe lanzar un Error con mensaje legible si falla
 */
const FieldEditModal = ({ field, onSave, onClose }) => {
  const [value, setValue] = useState(field?.value ?? "");
  const [error, setError] = useState(null);
  const { run, busy: isSaving } = useInFlight();

  // En un dato de lista solo se guarda una opción elegida y distinta de la actual.
  const canSave = field?.options ? Boolean(value) && value !== field.value : true;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSave) return undefined;
    return run(async () => {
      setError(null);
      try {
        await onSave(value.trim());
        onClose();
      } catch (err) {
        setError(err.message || "No pudimos guardar el dato.");
      }
    });
  };

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isSaving}>
        Cancelar
      </Button>
      <Button variant="primary" onClick={handleSubmit} loading={isSaving} disabled={!canSave}>
        Guardar
      </Button>
    </>
  );

  return (
    <Modal isOpen={Boolean(field)} onClose={onClose} title={field?.value ? `Editar ${field.label.toLowerCase()}` : `Agregar ${field?.label.toLowerCase()}`} size="sm" footer={footer}>
      <form onSubmit={handleSubmit}>
        {field?.options ? (
          <SearchSelect label={field.label} placeholder={field.placeholder} value={value} onChange={setValue} options={field.options} noResultsText="No encontramos esa ciudad." error={error} autoFocus fullWidth />
        ) : (
          <Input label={field?.label} placeholder={field?.placeholder} value={value} onChange={(e) => setValue(e.target.value)} error={error} maxLength={150} autoFocus fullWidth />
        )}
      </form>
    </Modal>
  );
};

export default FieldEditModal;
