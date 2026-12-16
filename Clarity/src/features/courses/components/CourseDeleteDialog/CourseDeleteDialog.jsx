import React from "react";
import { Alert, Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import "./CourseDeleteDialog.css";

const people = (count) => `${count} ${count === 1 ? "persona" : "personas"}`;

/**
 * Confirmación para borrar un curso. Antes de confirmar dice cuántas personas lo tienen, porque su
 * avance, sus resultados de las pruebas y su plazo se borran con el curso. Si el curso está publicado
 * y alguien lo tiene, ofrece archivarlo en su lugar (deja de estar disponible y se conserva lo hecho).
 *
 * `impact`: null (sin consulta, p. ej. proveedor) | { loading } | { data } | { error }.
 */
const CourseDeleteDialog = ({ isOpen, course, impact, isDeleting, onClose, onConfirm, onArchiveInstead }) => {
  const data = impact?.data;
  const enrolled = data?.enrollments ?? 0;
  const canArchive = Boolean(onArchiveInstead) && data?.status === "published" && enrolled > 0;
  const checking = Boolean(impact?.loading);

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isDeleting}>Cancelar</Button>
      {canArchive && (
        <Button variant="outline" onClick={onArchiveInstead} disabled={isDeleting}>Archivar en su lugar</Button>
      )}
      <Button variant="danger" onClick={onConfirm} loading={isDeleting} disabled={checking || isDeleting}>
        {enrolled > 0 ? "Eliminar de todos modos" : "Sí, eliminar"}
      </Button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Eliminar curso"
      size="sm"
      footer={footer}
      closeOnOverlay={!isDeleting}
      closeOnEscape={!isDeleting}
      hideClose={isDeleting}
    >
      <div className="course-delete">
        <p className="course-delete__question">
          ¿Eliminar <strong>{course?.title}</strong>? Esta acción no se puede deshacer.
        </p>

        {checking && <p className="course-delete__note" role="status">Revisando quién tiene este curso…</p>}

        {impact?.error && (
          <Alert variant="warning">
            No pudimos revisar cuántas personas lo tienen. Si alguien lo tiene, también se borrarán su avance, sus resultados de las pruebas y su plazo.
          </Alert>
        )}

        {data && enrolled === 0 && <p className="course-delete__note">Nadie tiene este curso todavía.</p>}

        {data && enrolled > 0 && (
          <Alert variant="danger" title={`${people(enrolled)} ${enrolled === 1 ? "tiene" : "tienen"} este curso`}>
            {data.inProgress > 0 && data.completed > 0 && <>({data.inProgress} en curso y {data.completed} {data.completed === 1 ? "terminado" : "terminados"}). </>}
            Al eliminarlo se borran su avance, sus resultados de las pruebas y su plazo.
            {canArchive && " Si solo quieres que deje de estar disponible, archívalo: nadie podrá tomarlo y se conserva lo que ya hicieron."}
          </Alert>
        )}
      </div>
    </Modal>
  );
};

export default CourseDeleteDialog;
