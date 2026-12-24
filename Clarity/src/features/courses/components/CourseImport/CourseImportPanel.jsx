import React, { useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui";
import CourseImportDialog from "./CourseImportDialog";
import "./CourseImport.css";

/** Carga masiva de cursos (solo Developer): un botón junto a «Crear». El formato y la plantilla se explican dentro del diálogo. */
export default function CourseImportActions({ onImported }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" iconLeft={<Upload size={16} />} onClick={() => setIsOpen(true)} title="Crea varios cursos a la vez desde archivos Markdown">
        Importar
      </Button>
      <CourseImportDialog isOpen={isOpen} onClose={() => setIsOpen(false)} onImported={onImported} />
    </>
  );
}
