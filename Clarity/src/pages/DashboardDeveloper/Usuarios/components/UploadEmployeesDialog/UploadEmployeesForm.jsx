import React, { useRef, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Download } from "lucide-react";
import { Alert } from "@/components/feedback";
import { Avatar, Badge, Button } from "@/components/ui";
import { previewEmployeeList, uploadEmployeeList, employeeTemplateUrl } from "../../services/adminService";
import { useInFlight } from "@/hooks/useInFlight";
import "./UploadEmployeesForm.css";

/**
 * Carga masiva en tres pasos: elegir archivo -> revisar quién quedó en la
 * lista (sin guardar ni invitar a nadie todavía) -> confirmar y recién ahí
 * mandar las invitaciones. Antes se subía y se invitaba en un solo paso, sin
 * forma de corroborar el contenido del Excel de antemano.
 *
 * Sin contenedor (Modal o vista de panel) para poder reusarlo en ambos.
 */
const UploadEmployeesForm = ({ organizationId, onUploaded, onCancel }) => {
  const [stage, setStage] = useState("select"); // 'select' | 'preview' | 'result'
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const { run: lock, busy: isSubmitting } = useInFlight();
  const fileInputRef = useRef(null);

  const handlePreview = (e) => {
    e.preventDefault();
    setError(null);
    const selected = fileInputRef.current?.files?.[0];
    if (!selected) {
      setError("Selecciona un archivo de Excel.");
      return;
    }

    return lock(async () => {
      try {
        const data = await previewEmployeeList(organizationId, selected);
        setFile(selected);
        setPreview(data);
        setStage("preview");
      } catch (err) {
        setError(err.message);
      }
    }, "submit");
  };

  const handleConfirm = () => {
    setError(null);
    return lock(async () => {
      try {
        const summary = await uploadEmployeeList(organizationId, file);
        setResult(summary);
        setStage("result");
        onUploaded?.();
      } catch (err) {
        setError(err.message);
      }
    }, "submit");
  };

  const startOver = () => {
    setFile(null);
    setPreview(null);
    setError(null);
    setStage("select");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  if (stage === "result") {
    return (
      <div className="upload-form">
        <div className="upload-form__summary">
          <CheckCircle2 size={16} className="upload-form__icon--success" aria-hidden="true" />
          {result.sent} {result.sent === 1 ? "invitación enviada" : "invitaciones enviadas"} de {result.total}{" "}
          {result.total === 1 ? "correo encontrado" : "correos encontrados"}.
        </div>

        {result.invited?.length > 0 && (
          <div className="upload-form__section">
            <p className="upload-form__heading">Invitados</p>
            <ul className="upload-form__list upload-form__list--compact">
              {result.invited.map((person) => (
                <li key={person.email}>
                  <strong>{person.nombre || person.email}</strong>
                  {person.nombre && <> — {person.email}</>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {result.failures.length > 0 && (
          <div className="upload-form__section">
            <p className="upload-form__heading upload-form__heading--icon">
              <AlertCircle size={16} className="upload-form__icon--danger" aria-hidden="true" />
              {result.failed} {result.failed === 1 ? "no se pudo enviar" : "no se pudieron enviar"}
            </p>
            <ul className="upload-form__list upload-form__list--compact">
              {result.failures.map((failure) => (
                <li key={failure.email}>
                  <strong>{failure.email}</strong> — {failure.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="upload-form__actions">
          <Button onClick={onCancel}>Listo</Button>
        </div>
      </div>
    );
  }

  if (stage === "preview") {
    const invitable = preview.rows.filter((row) => !row.alreadyMember);
    return (
      <div className="upload-form">
        <p className="upload-form__hint">
          Estas son las {preview.total} personas que encontramos en el archivo. Todavía no se mandó ninguna invitación.
        </p>

        {preview.invalidRows > 0 && (
          <div className="upload-form__warning">
            <AlertTriangle size={14} className="upload-form__icon--warning" aria-hidden="true" />
            {preview.invalidRows} fila{preview.invalidRows === 1 ? "" : "s"} con datos inválidos (correo no válido o repetido, falta el cargo o un dato demasiado largo) — se van a ignorar y te diremos el motivo de cada una.
          </div>
        )}

        <ul className="upload-form__list">
          {preview.rows.map((row) => (
            <li key={row.email} className="upload-form__row">
              <Avatar name={row.nombre || row.email} size="sm" />
              <div className="upload-form__row-text">
                <p className="upload-form__row-name">{row.nombre || "—"}</p>
                <p className="upload-form__row-meta">
                  {row.email} · {row.cargo ?? "—"} · {row.cedula ?? "—"}
                </p>
              </div>
              {row.alreadyMember && <Badge variant="neutral">Ya tiene acceso</Badge>}
            </li>
          ))}
        </ul>

        {error && <Alert variant="danger">{error}</Alert>}

        <div className="upload-form__actions upload-form__actions--between">
          <Button type="button" variant="ghost" onClick={startOver} disabled={isSubmitting}>
            Elegir otro archivo
          </Button>
          <Button type="button" onClick={handleConfirm} loading={isSubmitting} disabled={invitable.length === 0}>
            Confirmar y enviar {invitable.length} {invitable.length === 1 ? "invitación" : "invitaciones"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handlePreview} className="upload-form">
      <a href={employeeTemplateUrl} className="upload-form__template-link">
        <Download size={15} aria-hidden="true" />
        Descargar plantilla (.xlsx)
      </a>

      <div className="upload-form__field">
        <label htmlFor="employee-file" className="upload-form__heading">
          Archivo de Excel
        </label>
        <input id="employee-file" ref={fileInputRef} type="file" accept=".xlsx,.xls" required className="upload-form__file" />
        <p className="upload-form__caption">Columnas en este orden: Cédula, Nombre, Cargo, Correo.</p>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <div className="upload-form__actions">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" loading={isSubmitting}>
          Ver empleados
        </Button>
      </div>
    </form>
  );
};

export default UploadEmployeesForm;
