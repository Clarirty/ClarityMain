import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Modal, Alert, Skeleton } from "@/components/feedback";
import { Button, Badge } from "@/components/ui";
import { Select } from "@/components/form";
import { plural } from "@/lib/plural";
import * as api from "../services/banksApi";
import { MAX_SKILLS } from "../hooks/useExamDraft";
import { skillsSource } from "../utils/bankLabels";

const categoryOf = skill => skill.categoryName ?? skill.category ?? "";

/**
 * Revisión de las competencias de un cargo antes de generar su banco. La IA las propone a partir del nombre del cargo y a veces
 * acierta poco (a un Contador le salió Jira); aquí se quitan, se agregan y se aprueban. Se guardan por NOMBRE DE CARGO, así que
 * valen para todas las empresas que tengan ese cargo, y los bancos nuevos las usan en lugar de volver a preguntarle a la IA.
 */
const PositionSkillsDialog = ({ positionName, hasBank, taxonomy, isSaving, onSave, onClose }) => {
  const [loaded, setLoaded] = useState({ name: null, data: null, error: null });
  const [skills, setSkills] = useState(null);
  const [libraryId, setLibraryId] = useState("");

  useEffect(() => {
    let cancelled = false;
    api.resolvePositionSkills(positionName)
      .then(data => { if (!cancelled) { setLoaded({ name: positionName, data, error: null }); setSkills(data.skills ?? []); } })
      .catch(error => { if (!cancelled) setLoaded({ name: positionName, data: null, error: error.message || "No pudimos cargar las competencias del cargo." }); });
    return () => { cancelled = true; };
  }, [positionName]);

  const isLoading = loaded.name !== positionName;
  const source = skillsSource(loaded.data);
  const current = skills ?? [];
  const available = taxonomy.filter(item => !current.some(skill => skill.id === item.id));

  const add = () => {
    const found = taxonomy.find(item => item.id === libraryId);
    if (!found || current.length >= MAX_SKILLS) return;
    setSkills([...current, found]);
    setLibraryId("");
  };

  const footer = (
    <>
      <Button variant="ghost" onClick={onClose} disabled={isSaving}>Cancelar</Button>
      <Button onClick={() => onSave(current.map(skill => skill.id))} loading={isSaving} disabled={isLoading || current.length === 0}>Guardar competencias</Button>
    </>
  );

  return (
    <Modal isOpen onClose={onClose} title={`Competencias de «${positionName}»`} size="lg" footer={footer} hideClose={isSaving} closeOnOverlay={!isSaving}>
      <div className="position-skills">
        <p className="position-skills__note">
          Con estas competencias se genera el examen base del cargo. Se guardan por nombre de cargo: valen para <strong>todas las empresas</strong> que lo tengan.
          {hasBank && " Para aplicarlas al banco que ya existe, usa «Regenerar» después de guardar."}
        </p>

        {isLoading && <Skeleton height={140} />}
        {loaded.error && <Alert variant="danger">{loaded.error}</Alert>}

        {!isLoading && !loaded.error && (
          <>
            <div className="position-skills__head">
              {source && <Badge variant={source.variant}>{source.label}</Badge>}
              <span className="position-skills__count">{current.length} de {MAX_SKILLS} competencias</span>
            </div>

            {current.length === 0 ? <p className="position-skills__empty">Agrega al menos una competencia.</p> : (
              <ul className="position-skills__list">
                {current.map(skill => (
                  <li key={skill.id}>
                    <div>
                      <strong>{skill.skill}</strong>
                      {categoryOf(skill) && <span className="position-skills__category">{categoryOf(skill)}</span>}
                    </div>
                    <button type="button" className="position-skills__remove" aria-label={`Quitar ${skill.skill}`} onClick={() => setSkills(current.filter(item => item.id !== skill.id))} disabled={isSaving}>
                      <X size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {current.length < MAX_SKILLS ? (
              <div className="position-skills__add">
                <Select
                  label="Agregar una competencia" placeholder="Busca en la taxonomía…"
                  options={available.map(item => ({ value: item.id, label: `[${item.category ?? categoryOf(item)}] ${item.skill}` }))}
                  value={libraryId} onChange={setLibraryId}
                />
                <Button variant="outline" onClick={add} disabled={!libraryId}>Agregar</Button>
              </div>
            ) : (
              <p className="position-skills__empty">{plural(MAX_SKILLS, "competencia", "competencias")} es el máximo de un examen: quita una para agregar otra.</p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
};

export default PositionSkillsDialog;
