import React, { useState } from "react";
import { Download, FileUp } from "lucide-react";
import { Button } from "@/components/ui";
import CourseImportDialog from "./CourseImportDialog";
import { downloadCourseImportTemplate } from "./courseImportTemplate";
import "./CourseImport.css";

/**
 * Carga masiva de cursos (solo Developer): dos botones compactos junto a "Crear". El formato se explica dentro
 * del diálogo, donde se usa.
 */
export default function CourseImportActions({ onImported }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" iconLeft={<Download size={16} />} onClick={downloadCourseImportTemplate} title="Descarga un archivo Markdown de ejemplo">
        Plantilla
      </Button>
      <Button variant="outline" iconLeft={<FileUp size={18} />} onClick={() => setIsOpen(true)} title="Crea varios cursos a la vez desde archivos Markdown">
        Carga masiva
      </Button>
      <CourseImportDialog isOpen={isOpen} onClose={() => setIsOpen(false)} onImported={onImported} />
    </>
  );
}
