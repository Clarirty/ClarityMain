import React, { useState } from "react";
import { Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import { useInFlight } from "@/hooks/useInFlight";
import { AlertTriangle, Download, CheckCircle2 } from "lucide-react";
import { formatExamDate } from "@/features/laboratory/components/examFormat";
import "@/features/laboratory/components/ExamPages.css";

/**
 * Aviso previo a borrar la versión más antigua cuando se supera el máximo de
 * versiones conservadas. Permite guardar un informe PDF antes de confirmar.
 *
 * @param {{ id: string, version: number }} oldest  - Versión que se eliminará
 * @param {Object} [info]                           - Datos de esa versión (fecha, resultado)
 */
export const RetentionWarningDialog = ({ oldest, info, keepCount, isSaving, onDownload, onConfirm, onCancel }) => {
  const [downloaded, setDownloaded] = useState(false);
  const { run, busy: isDownloading } = useInFlight();

  // Un solo informe a la vez, y si la descarga falla el botón vuelve a estar disponible (antes se quedaba cargando).
  const handleDownload = () => run(async () => {
    let ok = false;
    try { ok = await onDownload(oldest.id); } catch { /* quien descarga ya avisa del error; aquí solo no se marca como descargado */ }
    if (ok) setDownloaded(true);
  }, "download");

  const footer = (
    <>
      <Button variant="ghost" onClick={onCancel} disabled={isSaving}>Cancelar</Button>
      <Button variant="outline" iconLeft={downloaded ? <CheckCircle2 size={16} /> : <Download size={16} />} onClick={handleDownload} loading={isDownloading} disabled={isSaving}>
        {downloaded ? "Informe descargado" : "Descargar informe PDF"}
      </Button>
      <Button variant="danger" onClick={onConfirm} loading={isSaving}>Guardar y eliminar versión {oldest.version}</Button>
    </>
  );

  return (
    <Modal isOpen onClose={isSaving ? () => {} : onCancel} title="Se eliminará la versión más antigua" size="md" footer={footer}>
      <div className="ret-dialog">
        <span className="ret-dialog__icon" aria-hidden="true"><AlertTriangle size={26} /></span>
        <div className="ret-dialog__body">
          <p className="ret-dialog__lead">
            Solo se conservan la versión vigente y las {keepCount - 1} anteriores. Al guardar la nueva versión, la <strong>versión {oldest.version}</strong> se borrará de forma permanente.
          </p>
          <div className="ret-dialog__card">
            <div><span className="exam-pg__label">Versión</span><strong>{oldest.version}</strong></div>
            {info?.createdAt && <div><span className="exam-pg__label">Creada</span><strong>{formatExamDate(info.createdAt)}</strong></div>}
            <div>
              <span className="exam-pg__label">Resultado</span>
              <strong>{info?.completedAt ? `${info.correct} de ${info.total} correctas (${info.percentage} %)` : "Sin responder"}</strong>
            </div>
          </div>
          <p className="exam-pg__muted">
            Antes de borrarla puedes guardar su informe PDF: puntaje, resultado por competencia y las preguntas falladas con la respuesta correcta.
          </p>
        </div>
      </div>
    </Modal>
  );
};
