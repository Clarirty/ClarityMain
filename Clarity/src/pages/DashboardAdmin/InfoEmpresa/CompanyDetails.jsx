import React, { useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import FieldEditModal from "../../CompanyContext/components/FieldEditModal/FieldEditModal";
import SettingRow from "@/components/ui/SettingRow/SettingRow";
import { listCities } from "../../CompanyContext/services/companyContextService";

/**
 * Datos que la empresa confirma a mano: el cuestionario no los pide, así que no
 * se deducen de las respuestas. La ubicación se elige de una lista de ciudades
 * de Colombia (`fromCities`); el sector es texto libre.
 */
const DETAIL_FIELDS = [
  { key: "industry", label: "Sector", placeholder: "Ej. Distribución de insumos médicos" },
  { key: "location", label: "Ubicación", placeholder: "Escribe una ciudad de Colombia…", fromCities: true },
];

export default function CompanyDetails({ context, responsible, email, onSaveDetail }) {
  const [editing, setEditing] = useState(null);
  const [cities, setCities] = useState([]);
  useEffect(() => {
    let active = true;
    listCities().then((data) => { if (active) setCities(data); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const details = context?.details ?? {};

  return (
    <section className="company-section" aria-labelledby="company-details-title">
      <header className="company-section__head"><h2 id="company-details-title">Datos generales</h2></header>
      <div className="company-box">
        <SettingRow label="Responsable" value={responsible} />
        <SettingRow label="Correo de contacto" value={email} />
        {DETAIL_FIELDS.map(({ key, label, placeholder, fromCities }) => (
          <SettingRow
            key={key}
            label={label}
            value={details[key]}
            action={
              <button type="button" className="setting-row__edit" onClick={() => setEditing({ key, label, placeholder, options: fromCities ? cities : undefined, value: details[key] ?? "" })} aria-label={`${details[key] ? "Editar" : "Agregar"} ${label.toLowerCase()}`}>
                <Pencil size={14} />
              </button>
            }
          />
        ))}
      </div>
      <FieldEditModal key={editing?.key ?? "closed"} field={editing} onSave={(value) => onSaveDetail(editing.key, value)} onClose={() => setEditing(null)} />
    </section>
  );
}
