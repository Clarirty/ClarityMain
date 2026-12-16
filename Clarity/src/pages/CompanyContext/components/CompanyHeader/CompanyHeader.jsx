import React, { useEffect, useState } from "react";
import { Avatar } from "@/components/ui";
import { Skeleton } from "@/components/feedback";
import { listCities } from "../../services/companyContextService";
import FieldEditModal from "../FieldEditModal/FieldEditModal";
import FactStrip from "./FactStrip";
import "./CompanyHeader.css";

/**
 * Datos que la empresa confirma a mano: el cuestionario no los pide, así que no
 * se deducen de las respuestas. Mientras no estén, se ven "Pendiente" con un
 * botón para agregarlos. La ubicación se elige de una lista de ciudades de
 * Colombia (`fromCities`); el sector es texto libre.
 */
const DETAIL_FIELDS = [
  { key: "industry", label: "Sector", placeholder: "Ej. Distribución de insumos médicos" },
  { key: "location", label: "Ubicación", placeholder: "Escribe una ciudad de Colombia…", fromCities: true },
];

/**
 * Encabezado de la empresa, sin tarjeta: identidad (avatar, nombre, responsable,
 * acciones debajo), los datos de la empresa a la derecha y la descripción. La
 * descripción es la respuesta de la empresa sobre a qué se dedica, sin
 * reinterpretar. Lo que ya se sabe (nombre, responsable) se ve de inmediato;
 * mientras el contexto carga, lo demás aparece como skeleton.
 *
 * @param {object} [context]            - Contexto guardado (answers, details, fechas). Sin él, se muestra cargando
 * @param {string} name                 - Nombre de la empresa
 * @param {string} responsible          - Nombre del responsable
 * @param {string} [email]              - Correo del responsable
 * @param {React.ReactNode} [actions]   - Botones a la derecha (p. ej. Editar)
 * @param {(key: string, value: string) => Promise<void>} [onSaveDetail] - Si falta, los datos son de solo lectura
 */
const CompanyHeader = ({ context, name, responsible, email, actions, onSaveDetail }) => {
  const [editingField, setEditingField] = useState(null);
  const [cities, setCities] = useState([]);
  const editable = Boolean(onSaveDetail);

  // La lista de ciudades se trae una vez, para que el buscador filtre al instante sin consultar el servidor por cada letra.
  useEffect(() => {
    if (editable) listCities().then(setCities).catch(() => {});
  }, [editable]);
  const loading = !context;
  const description = context?.answers?.activity?.final;
  const details = context?.details ?? {};

  const facts = [
    ...DETAIL_FIELDS.map(({ key, label, placeholder, fromCities }) => ({
      label,
      value: details[key],
      onEdit: onSaveDetail ? () => setEditingField({ key, label, placeholder, options: fromCities ? cities : undefined, value: details[key] ?? "" }) : undefined,
    })),
  ];

  return (
    <header className="company-header">
      <div className="company-header__main">
      <div className="company-header__top">
        <Avatar name={name ?? "Empresa"} size="xl" variant="rounded" />
        <div className="company-header__identity">
          <span className="company-header__kicker">Empresa</span>
          <h1 className="company-header__name">{name}</h1>
          <p className="company-header__responsible">
            Responsable: <strong>{responsible}</strong>
            {email && <span> · {email}</span>}
          </p>
          {actions && !loading && <div className="company-header__actions">{actions}</div>}
        </div>
      </div>

      {loading ? (
        <div className="company-header__description-skeleton">
          <Skeleton height="1.1em" />
          <Skeleton height="1.1em" width="60%" />
        </div>
      ) : (
        description && <p className="company-header__description">{description}</p>
      )}
      </div>

      <FactStrip facts={facts} loading={loading} />

      {onSaveDetail && (
        <FieldEditModal
          key={editingField?.key ?? "closed"}
          field={editingField}
          onSave={(value) => onSaveDetail(editingField.key, value)}
          onClose={() => setEditingField(null)}
        />
      )}
    </header>
  );
};

export default CompanyHeader;
