import React, { useRef, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Download, Upload, XCircle, Check } from "lucide-react";
import { Alert } from "@/components/feedback";
import { Badge, Button, DataTable } from "@/components/ui";
import { previewEmployeeList, uploadEmployeeList, employeeTemplateUrl } from "../../services/adminService";
import { useInFlight } from "@/hooks/useInFlight";
import "./UploadEmployeesForm.css";

/**
 * Carga masiva en tres pasos: elegir archivo -> revisar quién quedó en la
 * lista (sin guardar ni invitar a nadie todavía) -> confirmar y recién ahí
 * mandar las invitaciones. Antes se subía y se invitaba en un solo paso, sin
 * forma de corroborar el contenido del Excel de antemano.
 *
 * Sin contenedor (Modal) para poder reusarlo donde haga falta.
 */
const UploadEmployeesForm = ({ organizationId, onUploaded, onCancel }) => {
  const [stage, setStage] = useState("select"); // 'select' | 'preview' | 'result'
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const { run: lock, busy: isSubmitting } = useInFlight();
  const fileInputRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const [dragging, setDragging] = useState(false);
  const droppedRef = useRef(null);

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer?.files?.[0];
    if (!dropped) return;
    droppedRef.current = dropped;
    setFileName(dropped.name);
  };

  const handlePreview = (e) => {
    e.preventDefault();
    setError(null);
    const selected = droppedRef.current ?? fileInputRef.current?.files?.[0];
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
    setFileName("");
    droppedRef.current = null;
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

        <div className="modal-actions">
          <Button onClick={onCancel}>Listo</Button>
        </div>
      </div>
    );
  }

  if (stage === "preview") {
    const invitable = preview.rows.filter((row) => !row.alreadyMember);
    return (
      <div className="upload-form">
        <div className="upload-form__file-row">
          <p><code>{file?.name}</code> · {preview.total} {preview.total === 1 ? "persona" : "personas"}</p>
          <Button type="button" variant="ghost" size="sm" onClick={startOver} disabled={isSubmitting}>
            Cambiar archivo
          </Button>
        </div>

        {preview.invalidRows > 0 && (
          <Alert variant="warning" icon={<AlertTriangle size={16} />} title={`${invitable.length} ${invitable.length === 1 ? "fila lista" : "filas listas"} y ${preview.invalidRows} con errores`}>
            Las filas con datos inválidos (correo no válido o repetido, falta el cargo o un dato demasiado largo) no se invitan. Corrígelas y cárgalas de nuevo.
            {preview.invalid?.length > 0 && (
              <ul>
                {preview.invalid.map((item) => <li key={item.row}>Fila {item.row}{item.email ? ` (${item.email})` : ""}: {item.reason}</li>)}
              </ul>
            )}
          </Alert>
        )}

        <div className="upload-form__table">
          <DataTable>
            <thead>
              <tr><th>Nombre</th><th>Correo</th><th>Cargo</th><th>Cédula</th><th>Resultado</th></tr>
            </thead>
            <tbody>
              {preview.rows.map((row) => (
                <tr key={row.email}>
                  <td className="col-name">{row.nombre || "—"}</td>
                  <td>{row.email}</td>
                  <td>{row.cargo ?? "—"}</td>
                  <td>{row.cedula ?? "—"}</td>
                  <td>
                    {row.alreadyMember
                      ? <Badge variant="danger"><XCircle aria-hidden="true" />Ya tiene acceso</Badge>
                      : <Badge variant="success"><Check aria-hidden="true" />Lista</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>

        {error && <Alert variant="danger">{error}</Alert>}

        <div className="modal-actions">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleConfirm} loading={isSubmitting} disabled={invitable.length === 0}>
            Invitar {invitable.length} {invitable.length === 1 ? "persona" : "personas"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handlePreview} className="upload-form" noValidate>
      <div
        className={`upload-form__drop${dragging ? " is-dragging" : ""}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <Upload size={22} aria-hidden="true" />
        <strong>{fileName || "Arrastra un .xlsx o elige un archivo"}</strong>
        <p>Columnas en este orden: Cédula, Nombre, Cargo, Correo.</p>
        <Button type="button" variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>Elegir archivo</Button>
        <input
          id="employee-file" ref={fileInputRef} type="file" accept=".xlsx,.xls" className="upload-form__file" aria-label="Archivo de Excel" tabIndex={-1}
          onChange={(event) => { droppedRef.current = null; setFileName(event.target.files?.[0]?.name ?? ""); }}
        />
      </div>

      <a href={employeeTemplateUrl} className="upload-form__template-link">
        <Download size={15} aria-hidden="true" />
        Descargar plantilla (.xlsx)
      </a>

      {error && <Alert variant="danger">{error}</Alert>}

      <div className="modal-actions">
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
