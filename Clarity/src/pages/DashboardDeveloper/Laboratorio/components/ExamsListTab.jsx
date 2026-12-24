import React, { useState } from "react";
import { Badge, Button, DataTable } from "@/components/ui";
import { Input, Select } from "@/components/form";
import { FlaskConical, Search } from "lucide-react";
import { LoadError, RowsSkeleton } from "@/components/feedback";
import { plural } from "@/lib/plural";

const STATUS = {
  approved: { label: "Aprobado", variant: "success" },
  draft: { label: "Borrador", variant: "neutral" },
  completed: { label: "Completado", variant: "info" },
};
const STATUS_PILLS = [
  { value: "", label: "Todos" },
  { value: "approved", label: "Aprobados" },
  { value: "completed", label: "Completados" },
  { value: "draft", label: "Borradores" },
];

const companyOf = (exam) => exam.user?.companies?.name || exam.user?.company?.name || null;

/**
 * Lista de fichas diagnósticas (una por persona) en una tabla: búsqueda, empresa y estado en la misma caja.
 * Cada fila abre la ficha lateral con sus versiones.
 */
export const ExamsListTab = ({
  existingExams = [],
  isLoading = false,
  error = "",
  onRetry,
  filteredExams = [],
  searchQuery = "",
  setSearchQuery,
  companyFilter = "",
  setCompanyFilter,
  onOpenExamForEdit,
  onSwitchToCreator
}) => {
  const [statusFilter, setStatusFilter] = useState("");
  const companyOptions = Array.from(new Set(existingExams.map(companyOf).filter(Boolean)));
  const rows = statusFilter ? filteredExams.filter((exam) => exam.status === statusFilter) : filteredExams;

  if (isLoading && existingExams.length === 0) return <RowsSkeleton label="Cargando exámenes…" />;
  if (error && existingExams.length === 0) return <LoadError title="No pudimos cargar el laboratorio" description={error} onRetry={onRetry} />;

  if (existingExams.length === 0) {
    return (
      <div className="lab-exams-empty">
        <FlaskConical size={28} aria-hidden="true" />
        <h3>Aún no hay exámenes diagnósticos</h3>
        <p>Crea el primero: eliges a la persona y su cargo, y la IA propone las preguntas.</p>
        <Button variant="primary" size="sm" onClick={onSwitchToCreator}>Crear examen</Button>
      </div>
    );
  }

  return (
    <div className="lab-exams-box fade-in">
      <div className="lab-exams-box__toolbar" role="search">
        <div className="lab-exams-box__search">
          <Input size="sm" iconLeft={<Search size={16} aria-hidden="true" />} placeholder="Buscar por persona, cargo o correo" aria-label="Buscar exámenes" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} fullWidth />
        </div>
        {companyOptions.length > 1 && (
          <Select className="lab-exams-box__select" ariaLabel="Empresa" options={[{ value: "", label: "Todas las empresas" }, ...companyOptions.map((value) => ({ value, label: value }))]} value={companyFilter} onChange={setCompanyFilter} placeholder="Todas las empresas" />
        )}
        <div className="filter-bar__pills" role="group" aria-label="Estado del examen">
          {STATUS_PILLS.map((pill) => (
            <button key={pill.value || "all"} type="button" className={`filter-pill ${statusFilter === pill.value ? "active" : ""}`} aria-pressed={statusFilter === pill.value} onClick={() => setStatusFilter(pill.value)}>
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="lab-exams-box__none">Ningún examen coincide con la búsqueda o los filtros.</p>
      ) : (
        <DataTable clickable>
          <thead>
            <tr>
              <th>Persona y cargo</th>
              <th>Empresa</th>
              <th className="col-num">Versiones</th>
              <th>Contenido</th>
              <th>Estado</th>
              <th className="col-actions">Acción</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((exam) => {
              const status = STATUS[exam.status] || { label: exam.status, variant: "neutral" };
              const open = () => onOpenExamForEdit(exam);
              return (
                <tr key={exam.id} className="exam-card-item" tabIndex={0} onClick={open} onKeyDown={(event) => event.key === "Enter" && open()}>
                  <td>
                    <div className="col-name">{exam.user?.full_name || "Usuario asignado"}</div>
                    <div className="col-sub">{exam.jobTitle}</div>
                  </td>
                  <td>{companyOf(exam) || <span className="col-muted">Sin empresa</span>}</td>
                  <td className="col-num">{exam.versions?.length ? `v${exam.versions[0].version}` : "—"}</td>
                  <td className="col-muted">{plural(exam.totalQuestions, "pregunta", "preguntas")} · {plural(exam.skillIds?.length || 0, "habilidad", "habilidades")}</td>
                  <td><Badge variant={status.variant}>{status.label}</Badge></td>
                  <td className="col-actions">
                    <Button variant={exam.status === "draft" ? "outline" : "ghost"} size="sm" onClick={(event) => { event.stopPropagation(); open(); }}>
                      {exam.status === "draft" ? "Revisar" : "Ver ficha"}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      )}
    </div>
  );
};
