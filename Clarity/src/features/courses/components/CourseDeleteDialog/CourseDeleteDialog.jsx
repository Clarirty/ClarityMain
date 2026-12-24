import React, { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { Alert, Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import { Input } from "@/components/form";
import "@/components/feedback/ConfirmActionModal/ConfirmActionModal.css";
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
  // Con personas asignadas es irreversible para ellas: hay que escribir el nombre del curso.
  const [typed, setTyped] = useState("");
  const needsName = enrolled > 0;
  const blocked = needsName && typed.trim() !== (course?.title ?? "").trim();
  const close = () => { setTyped(""); onClose(); };

  const footer = (
    <>
      <Button variant="secondary" onClick={close} disabled={isDeleting}>Cancelar</Button>
      {canArchive && (
        <Button variant="outline" onClick={onArchiveInstead} disabled={isDeleting}>Archivar en su lugar</Button>
      )}
      <Button variant="danger" onClick={() => { setTyped(""); onConfirm(); }} loading={isDeleting} disabled={checking || isDeleting || blocked}>
        {enrolled > 0 ? "Eliminar de todos modos" : "Eliminar curso"}
      </Button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={needsName ? "Eliminar curso con personas asignadas" : "Eliminar curso"}
      size="sm"
      footer={footer}
      closeOnOverlay={!isDeleting}
      closeOnEscape={!isDeleting}
      hideClose={isDeleting}
    >
      <div className="course-delete">
        <p className="confirm-dialog__level"><ShieldAlert size={14} aria-hidden="true" /> {needsName ? "Nivel 3 · Irreversible" : "Nivel 1 · Revisa antes de eliminar"}</p>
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

        {needsName && <Input label={`Escribe «${course?.title}» para confirmar`} value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" fullWidth />}
      </div>
    </Modal>
  );
};

export default CourseDeleteDialog;
