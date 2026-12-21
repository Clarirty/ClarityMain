import React, { useEffect, useMemo, useState } from "react";
import { Alert, LoadingState, Modal } from "@/components/feedback";
import { Button } from "@/components/ui";
import { Input, Select } from "@/components/form";
import { apiRequest } from "@/lib/apiRequest";
import { plural } from "@/lib/plural";
import { dateInDays, endOfLocalDay, tomorrowText } from "../assignmentSummary";
import "./AssignCourseDialog.css";

// Tope por asignación que acepta el servidor (MAX_PEOPLE_PER_ASSIGNMENT).
const MAX_PEOPLE = 200;

/**
 * Asigna un curso a varias personas de la empresa. La asignación es obligatoria y lleva fecha límite: al elegir el curso se propone
 * la que da su plazo (`dueDays`) y se puede cambiar; si el curso no tiene plazo hay que elegirla. Se monta solo mientras está abierto.
 *
 * @param {{ id: string, name: string, email: string, cargo: string }[]} people  personas a las que se les puede asignar
 * @param {string[]} [initialUserIds]  personas ya marcadas (cuando se abre desde el perfil de una)
 * @param {(result: object) => void} onAssigned
 */
const AssignCourseDialog = ({ people, initialUserIds = [], onClose, onAssigned }) => {
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [courseId, setCourseId] = useState("");
  const [selected, setSelected] = useState(() => new Set(initialUserIds));
  const [query, setQuery] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiRequest("/company-profile/assignable-courses", { signal: controller.signal })
      .then(setCatalog)
      .catch(cause => { if (cause.name !== "AbortError") setLoadError(cause.message || "No pudimos cargar los cursos disponibles."); });
    return () => controller.abort();
  }, []);

  const visible = useMemo(() => {
    const text = query.trim().toLocaleLowerCase("es");
    return people.filter(person => !text || `${person.name} ${person.email} ${person.cargo}`.toLocaleLowerCase("es").includes(text));
  }, [people, query]);

  const course = catalog?.courses.find(item => item.id === courseId) ?? null;
  const hasDeadline = Boolean(dueDate);
  const chooseCourse = id => {
    setCourseId(id);
    const days = catalog?.courses.find(item => item.id === id)?.dueDays;
    setDueDate(days ? dateInDays(days) : "");
  };
  const tooMany = selected.size > MAX_PEOPLE;
  const canSubmit = Boolean(courseId) && selected.size > 0 && !tooMany && hasDeadline && !isSubmitting;
  const allVisibleSelected = visible.length > 0 && visible.every(person => selected.has(person.id));

  const toggle = id => setSelected(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const toggleAllVisible = () => setSelected(current => {
    const next = new Set(current);
    for (const person of visible) { if (allVisibleSelected) next.delete(person.id); else next.add(person.id); }
    return next;
  });

  const submit = async () => {
    setIsSubmitting(true);
    setSubmitError("");
    try {
      const result = await apiRequest("/company-profile/assignments", { method: "POST", body: { courseId, userIds: [...selected], dueAt: endOfLocalDay(dueDate) || undefined } });
      onAssigned(result);
    } catch (cause) {
      setSubmitError(cause.message || "No pudimos asignar el curso.");
      setIsSubmitting(false);
    }
  };

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
      <Button variant="primary" onClick={submit} loading={isSubmitting} disabled={!canSubmit}>
        {selected.size ? `Asignar a ${plural(selected.size, "persona", "personas")}` : "Asignar"}
      </Button>
    </>
  );

  return (
    <Modal isOpen onClose={onClose} title="Asignar un curso" size="md" footer={footer} hideClose={isSubmitting} closeOnOverlay={!isSubmitting}>
      <div className="assign-course">
        {loadError && <Alert variant="danger">{loadError}</Alert>}
        {!catalog && !loadError && <LoadingState label="Cargando cursos…" />}
        {catalog && catalog.courses.length === 0 && <Alert variant="warning">Tu empresa aún no tiene cursos publicados para asignar.</Alert>}
        {catalog && catalog.courses.length > 0 && (
          <>
            <Select
              label="Curso" placeholder="Elige un curso" value={courseId} onChange={chooseCourse}
              options={catalog.courses.map(course => ({ value: course.id, label: course.title }))}
            />

            <Input
              label="Fecha límite" type="date" fullWidth value={dueDate} min={tomorrowText()} onChange={event => setDueDate(event.target.value)}
              helperText={!course ? "Elige primero el curso."
                : course.dueDays ? `Propuesta según el plazo del curso (${plural(course.dueDays, "día", "días")}); puedes cambiarla.`
                  : "Obligatoria: este curso no tiene un plazo definido."}
            />

            <fieldset className="assign-course__people">
              <legend>Personas ({selected.size} seleccionadas)</legend>
              <Input aria-label="Buscar personas" placeholder="Buscar por nombre, correo o cargo" fullWidth value={query} onChange={event => setQuery(event.target.value)} />
              {visible.length === 0 ? <p className="assign-course__empty">No encontramos personas.</p> : (
                <>
                  <label className="assign-course__row assign-course__row--all">
                    <input type="checkbox" checked={allVisibleSelected} onChange={toggleAllVisible} />
                    <span>{query.trim() ? "Seleccionar las que se ven" : "Seleccionar todas"}</span>
                  </label>
                  <div className="assign-course__list">
                    {visible.map(person => (
                      <label key={person.id} className="assign-course__row">
                        <input type="checkbox" checked={selected.has(person.id)} onChange={() => toggle(person.id)} />
                        <span><strong>{person.name}</strong><small>{person.cargo}</small></span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </fieldset>
          </>
        )}
        {tooMany && <Alert variant="warning">Puedes asignar a {MAX_PEOPLE} personas por vez y llevas {selected.size}. Desmarca {selected.size - MAX_PEOPLE} o haz la asignación en dos tandas.</Alert>}
        {submitError && <Alert variant="danger">{submitError}</Alert>}
      </div>
    </Modal>
  );
};

export default AssignCourseDialog;
