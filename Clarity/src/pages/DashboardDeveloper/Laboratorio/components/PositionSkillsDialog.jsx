import React, { useEffect, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { Modal, Alert, Skeleton } from "@/components/feedback";
import { Button, Badge } from "@/components/ui";
import { Input } from "@/components/form";
import { plural } from "@/lib/plural";
import * as api from "../services/banksApi";
import { MAX_SKILLS } from "../hooks/useExamDraft";
import { skillsSource } from "../utils/bankLabels";

// Cuántas sugerencias de la taxonomía se muestran bajo la búsqueda.
const SUGGESTIONS = 6;

/**
 * Revisión de las competencias de un cargo antes de generar su banco. La IA las propone a partir del nombre del cargo y a veces
 * acierta poco (a un Contador le salió Jira); aquí se quitan, se agregan y se aprueban. Se guardan por NOMBRE DE CARGO, así que
 * valen para todas las empresas que tengan ese cargo, y los bancos nuevos las usan en lugar de volver a preguntarle a la IA.
 */
const PositionSkillsDialog = ({ positionName, hasBank, taxonomy, isSaving, onSave, onClose }) => {
  const [loaded, setLoaded] = useState({ name: null, data: null, error: null });
  const [skills, setSkills] = useState(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    api.resolvePositionSkills(positionName)
      .then((data) => { if (!cancelled) { setLoaded({ name: positionName, data, error: null }); setSkills(data.skills ?? []); } })
      .catch((error) => { if (!cancelled) setLoaded({ name: positionName, data: null, error: error.message || "No pudimos cargar las competencias del cargo." }); });
    return () => { cancelled = true; };
  }, [positionName]);

  const isLoading = loaded.name !== positionName;
  const source = skillsSource(loaded.data);
  const current = skills ?? [];
  const needle = query.trim().toLowerCase();
  const matches = taxonomy
    .filter((item) => !current.some((skill) => skill.id === item.id))
    .filter((item) => !needle || `${item.skill} ${item.category ?? ""}`.toLowerCase().includes(needle))
    .slice(0, SUGGESTIONS);

  const add = (item) => {
    if (current.length >= MAX_SKILLS) return;
    setSkills([...current, item]);
    setQuery("");
  };

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isSaving}>Cancelar</Button>
      <Button onClick={() => onSave(current.map((skill) => skill.id))} loading={isSaving} disabled={isLoading || current.length === 0}>Guardar competencias</Button>
    </>
  );

  return (
    <Modal isOpen onClose={onClose} title="Competencias del cargo" size="md" footer={footer} hideClose={isSaving} closeOnOverlay={!isSaving}>
      <div className="position-skills">
        <p className="position-skills__note">{positionName}. {plural(current.length, "competencia", "competencias")} de {MAX_SKILLS}. Se guardan por nombre de cargo: valen para <strong>todas las empresas</strong> que lo tengan.</p>

        {isLoading && <Skeleton height={140} />}
        {loaded.error && <Alert variant="danger">{loaded.error}</Alert>}

        {!isLoading && !loaded.error && (
          <>
            {source && <div><Badge variant={source.variant}>{source.label}</Badge></div>}

            {current.length === 0 ? <p className="position-skills__empty">Agrega al menos una competencia.</p> : (
              <ul className="position-skills__chips">
                {current.map((skill) => (
                  <li key={skill.id}>
                    {skill.skill}
                    <button type="button" aria-label={`Quitar ${skill.skill}`} onClick={() => setSkills(current.filter((item) => item.id !== skill.id))} disabled={isSaving}>
                      <X size={12} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {current.length < MAX_SKILLS ? (
              <>
                <Input label="Agregar desde la taxonomía" placeholder="Buscar habilidad" iconLeft={<Search size={16} aria-hidden="true" />} value={query} onChange={(event) => setQuery(event.target.value)} fullWidth />
                <div className="position-skills__suggestions">
                  {matches.map((item) => (
                    <Button key={item.id} variant="secondary" size="sm" iconLeft={<Plus size={14} />} onClick={() => add(item)} disabled={isSaving}>{item.skill}</Button>
                  ))}
                  {matches.length === 0 && <p className="position-skills__empty">Sin resultados en la taxonomía.</p>}
                </div>
              </>
            ) : (
              <p className="position-skills__empty">{plural(MAX_SKILLS, "competencia", "competencias")} es el máximo de un examen: quita una para agregar otra.</p>
            )}

            {hasBank && <Alert variant="info" title="Cambiarlas no modifica el banco publicado">Regenera el banco para que las preguntas las reflejen.</Alert>}
          </>
        )}
      </div>
    </Modal>
  );
};

export default PositionSkillsDialog;
