import React, { useState } from "react";
import { Alert, useToast } from "@/components/feedback";
import { Button, DataTable, InlineEmpty, SlideOver } from "@/components/ui";
import { Input, Select } from "@/components/form";
import { useInFlight } from "@/hooks/useInFlight";
import { plural } from "@/lib/plural";
import { setCompanyCourseLimit } from "../../services/courseService";
import "./CourseCapacityDrawer.css";

/**
 * Capacidad de creación (Developer): cuántos cursos propios puede tener cada organización. Se elige una (o «Ajustar» en
 * la tabla), se guarda su cupo y los cursos que ya existen conservan su contenido.
 */
const CourseCapacityDrawer = ({ companies, onChanged, onClose }) => {
  const toast = useToast();
  const { run, busy } = useInFlight();
  const [selectedId, setSelectedId] = useState("");
  const [limit, setLimit] = useState("");
  const [error, setError] = useState("");
  const selected = companies.find((company) => company.id === selectedId);

  const choose = (id) => {
    setSelectedId(id);
    setError("");
    setLimit(String(companies.find((company) => company.id === id)?.course_creation_limit ?? ""));
  };
  const value = Number(limit);
  const valid = limit !== "" && Number.isInteger(value) && value >= 0 && value <= 100000;

  const save = (event) => {
    event.preventDefault();
    if (!selected || !valid) return undefined;
    return run(async () => {
      setError("");
      try {
        await setCompanyCourseLimit(selected.id, value);
        toast.success("Cupo actualizado. Los cursos existentes conservan su contenido.");
        await onChanged();
      } catch (cause) { setError(cause.message || "No pudimos guardar el cupo."); }
    });
  };

  return (
    <SlideOver isOpen onClose={onClose} title="Capacidad de creación" description="Cursos propios por organización." size="md">
      {companies.length === 0 ? <InlineEmpty>Aún no hay empresas vinculadas. Cuando se registren, podrás definir su cupo aquí.</InlineEmpty> : (
        <div className="course-capacity">
          <form className="course-capacity__form" onSubmit={save}>
            <Select label="Organización" value={selectedId} onChange={choose} placeholder="Selecciona una organización" options={companies.map((company) => ({ value: company.id, label: company.name }))} disabled={busy} />
            <Input label="Cupo de cursos propios" type="number" min="0" max="100000" step="1" value={limit} onChange={(event) => setLimit(event.target.value)} disabled={!selected || busy} fullWidth />
            {selected && <p className="course-capacity__hint">{plural(selected.used, "curso creado", "cursos creados")} en esta organización.</p>}
            {error && <Alert variant="danger">{error}</Alert>}
            <Button type="submit" loading={busy} disabled={!selected || !valid}>Guardar cupo</Button>
          </form>

          <DataTable>
            <thead><tr><th>Organización</th><th>Usados / cupo</th><th className="col-actions">Acción</th></tr></thead>
            <tbody>
              {companies.map((company) => (
                <tr key={company.id}>
                  <td className="col-name">{company.name}</td>
                  <td>{company.used} / {company.course_creation_limit}</td>
                  <td className="col-actions"><Button variant="ghost" size="sm" aria-label={`Ajustar el cupo de ${company.name}`} onClick={() => choose(company.id)}>Ajustar</Button></td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      )}
    </SlideOver>
  );
};

export default CourseCapacityDrawer;
