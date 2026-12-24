import React, { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, FileText, Upload, X } from "lucide-react";
import { Modal } from "@/components/feedback";
import { Badge, Button } from "@/components/ui";
import { previewCourseImport, runCourseImport } from "../../services/courseService";
import "./CourseImport.css";
import { downloadCourseImportTemplate } from "./courseImportTemplate";

// Cada archivo .md es un curso: hasta 50 por carga, 1 MB cada uno y 6 MB en total.
const FILE_MAX = 1_000_000;
const TOTAL_MAX = 6_000_000;
const FILES_MAX = 50;
const ACCEPTED = /\.(md|markdown|txt)$/i;

const STATUS = {
  ready: { variant: "primary", label: "Listo para crear" },
  exists: { variant: "neutral", label: "Ya cargado" },
  error: { variant: "danger", label: "Con errores" },
  created: { variant: "success", label: "Creado como borrador" },
  skipped: { variant: "neutral", label: "Ya existía" },
};

const sizeLabel = bytes => (bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function moduleCounts(modules) {
  const count = type => modules.filter(module => module.type === type).length;
  return [
    count("rich_text") && plural(count("rich_text"), "lectura", "lecturas"),
    count("video") && plural(count("video"), "video", "videos"),
    count("quiz") && plural(count("quiz"), "quiz", "quizzes"),
  ].filter(Boolean).join(" · ") || "Sin módulos";
}

const ErrorList = ({ errors }) => (
  <ul className="course-import__errors">
    {errors.map((error, index) => <li key={`${error.line}-${index}`}><b>Línea {error.line}</b> {error.message}</li>)}
  </ul>
);

/**
 * Diálogo de carga masiva: 1) elegir uno o varios .md (cada archivo es un
 * curso con todos sus módulos), 2) vista previa que el
 * servidor calcula sin guardar nada (qué cursos, qué módulos y qué errores con
 * su línea), 3) crear los cursos listos como borradores y ver el resultado.
 */
export default function CourseImportDialog({ isOpen, onClose, onImported }) {
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [problem, setProblem] = useState("");
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const reset = () => { setFiles([]); setProblem(""); setPreview(null); setResult(null); setBusy(false); };
  const close = () => { if (busy) return; if (result?.totals.created) onImported?.(); reset(); onClose(); };

  const addFiles = async (list) => {
    setProblem("");
    setPreview(null);
    const picked = [...list];
    const rejected = picked.filter(file => !ACCEPTED.test(file.name));
    const tooBig = picked.filter(file => ACCEPTED.test(file.name) && file.size > FILE_MAX);
    const valid = picked.filter(file => ACCEPTED.test(file.name) && file.size <= FILE_MAX);
    const read = await Promise.all(valid.map(async file => ({ name: file.name, size: file.size, content: await file.text() })));
    const merged = [...files.filter(file => !read.some(item => item.name === file.name)), ...read];
    const messages = [];
    if (rejected.length) messages.push(`Solo se aceptan archivos .md: ${rejected.map(file => file.name).join(", ")}.`);
    if (tooBig.length) messages.push(`Cada archivo puede pesar hasta 1 MB: ${tooBig.map(file => file.name).join(", ")}.`);
    if (merged.length > FILES_MAX) messages.push(`Puedes subir hasta ${FILES_MAX} cursos (archivos) por vez.`);
    setProblem(messages.join(" "));
    setFiles(merged.slice(0, FILES_MAX));
  };

  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  const payload = () => files.map(({ name, content }) => ({ name, content }));

  const call = async (action, onSuccess) => {
    setBusy(true);
    setProblem("");
    try { onSuccess(await action(payload())); } catch (cause) { setProblem(cause.message || "No pudimos procesar los archivos. Intenta de nuevo."); } finally { setBusy(false); }
  };

  const review = () => call(previewCourseImport, setPreview);
  const create = () => call(runCourseImport, setResult);

  const footer = result ? (
    <Button onClick={close}>Listo</Button>
  ) : preview ? (
    <>
      <Button variant="ghost" onClick={() => setPreview(null)} disabled={busy}>Cambiar archivos</Button>
      <Button onClick={create} loading={busy} disabled={!preview.totals.ready}>
        {preview.totals.ready ? `Crear ${plural(preview.totals.ready, "curso", "cursos")} como borrador` : "No hay cursos listos"}
      </Button>
    </>
  ) : (
    <>
      <Button variant="ghost" onClick={close} disabled={busy}>Cancelar</Button>
      <Button onClick={review} loading={busy} disabled={!files.length || totalSize > TOTAL_MAX}>Revisar archivos</Button>
    </>
  );

  return (
    <Modal isOpen={isOpen} onClose={close} title="Importar cursos desde Markdown" size="lg" footer={footer} closeOnOverlay={!busy} closeOnEscape={!busy} hideClose={busy}>
      <div className="course-import">
        {problem && <p className="course-import__problem" role="alert"><AlertCircle size={16} aria-hidden="true" /> {problem}</p>}

        {result ? (
          <>
            <div className="course-import__totals" role="status">
              <span><b>{result.totals.created}</b> creados como borrador</span>
              <span><b>{result.totals.skipped}</b> ya existían</span>
              <span><b>{result.totals.error}</b> con errores</span>
            </div>
            <ul className="course-import__courses">
              {result.results.map((item, index) => (
                <li key={`${item.file}-${item.line}-${index}`} className="course-import__course">
                  <div className="course-import__course-head">
                    <span><strong>{item.title || "Sin título"}</strong><small><FileText size={12} aria-hidden="true" /> {item.file}</small></span>
                    <Badge variant={STATUS[item.status].variant}>{STATUS[item.status].label}</Badge>
                  </div>
                  {item.errors.length > 0 && <ErrorList errors={item.errors} />}
                </li>
              ))}
            </ul>
            {result.totals.created > 0 && <p className="course-import__hint">Los cursos nuevos están en el catálogo como borradores: revísalos y publícalos desde el editor.</p>}
          </>
        ) : preview ? (
          <>
            <div className="course-import__totals" role="status">
              <span><b>{preview.totals.ready}</b> listos</span>
              <span><b>{preview.totals.exists}</b> ya cargados</span>
              <span><b>{preview.totals.error}</b> con errores</span>
            </div>
            <ul className="course-import__courses">
              {preview.courses.map((course, index) => (
                <li key={`${course.file}-${index}`} className="course-import__course">
                  <div className="course-import__course-head">
                    <span>
                      <strong>{course.title || "Sin título"}</strong>
                      <small><FileText size={12} aria-hidden="true" /> {course.file} · {moduleCounts(course.modules)}{course.competencies.length ? ` · ${course.competencies.join(", ")}` : ""}</small>
                    </span>
                    <Badge variant={STATUS[course.status].variant}>{STATUS[course.status].label}</Badge>
                  </div>
                  {course.errors.length > 0 && <ErrorList errors={course.errors} />}
                </li>
              ))}
            </ul>
            {preview.totals.error > 0 && <p className="course-import__hint">Los cursos con errores no se crean. Corrige el archivo y vuelve a subirlo: los que ya se crearon no se duplican.</p>}
          </>
        ) : (
          <>
            <div
              className={`course-import__drop${dragging ? " is-dragging" : ""}`}
              onDragOver={event => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={event => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files); }}
            >
              <Upload size={26} aria-hidden="true" />
              <p><strong>Arrastra aquí tus archivos .md</strong> o elígelos desde tu equipo.</p>
              <small>Cada archivo es un curso (<code>#</code> título) y cada <code>##</code> un módulo (lectura, <code>Video:</code> o <code>Quiz:</code>). Se crean como borradores. Hasta {FILES_MAX} archivos de 1 MB por carga.</small>
              <div className="course-import__drop-actions">
                <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()}>Elegir archivos</Button>
                <Button variant="ghost" size="sm" iconLeft={<Download size={15} />} onClick={downloadCourseImportTemplate}>Descargar plantilla</Button>
              </div>
              <input ref={inputRef} type="file" accept=".md,.markdown,.txt,text/markdown" multiple hidden onChange={event => { addFiles(event.target.files); event.target.value = ""; }} />
            </div>
            {files.length > 0 && (
              <ul className="course-import__files" aria-label="Archivos elegidos">
                {files.map(file => (
                  <li key={file.name}>
                    <FileText size={16} aria-hidden="true" />
                    <span>{file.name}</span>
                    <small>{sizeLabel(file.size)}</small>
                    <button type="button" onClick={() => setFiles(current => current.filter(item => item.name !== file.name))} aria-label={`Quitar ${file.name}`}><X size={15} /></button>
                  </li>
                ))}
              </ul>
            )}
            {totalSize > TOTAL_MAX && <p className="course-import__problem" role="alert"><AlertCircle size={16} aria-hidden="true" /> Los archivos juntos pesan {sizeLabel(totalSize)}; el máximo es 6 MB.</p>}
            <p className="course-import__hint"><CheckCircle2 size={14} aria-hidden="true" /> Primero verás una vista previa: nada se guarda hasta que confirmes.</p>
          </>
        )}
      </div>
    </Modal>
  );
}
