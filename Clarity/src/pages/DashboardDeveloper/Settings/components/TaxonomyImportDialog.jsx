import React, { useState } from "react";
import { Upload } from "lucide-react";
import { Modal } from "@/components/feedback";
import { Button } from "@/components/ui";

/** Primer paso de cargar o reemplazar la taxonomía: elegir el archivo (o arrastrarlo). Nada cambia hasta revisar el plan. */
const TaxonomyImportDialog = ({ isLoad, onPick, onFile, onClose }) => {
  const [dragging, setDragging] = useState(false);
  const drop = (event) => {
    event.preventDefault();
    setDragging(false);
    onFile(event.dataTransfer.files?.[0]);
  };

  return (
    <Modal
      isOpen onClose={onClose} size="sm" title={isLoad ? "Cargar taxonomía" : "Importar y reemplazar taxonomía"}
      footer={<Button variant="ghost" onClick={onClose}>Cancelar</Button>}
    >
      <div
        className={`taxonomy-drop${dragging ? " taxonomy-drop--over" : ""}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
      >
        <Upload size={20} aria-hidden="true" />
        <strong>Elige el archivo de taxonomía</strong>
        <p>.xlsx, .xls, .csv o .tsv con categoría, subcategoría, habilidad y descripción.{isLoad ? "" : " Reemplaza la taxonomía completa."}</p>
        <Button variant="secondary" size="sm" onClick={onPick}>Elegir archivo</Button>
      </div>
    </Modal>
  );
};

export default TaxonomyImportDialog;
