import React from "react";
import { Card } from "@/components/ui";

/**
 * Tarjeta de una sección del perfil de la empresa, con el mismo encabezado que
 * las tarjetas del panel de administración: ícono de acento y título.
 */
const ProfileCard = ({ icon: Icon, title, className = "", children }) => (
  <Card variant="default" className={["profile-card", className].filter(Boolean).join(" ")}>
    <Card.Header>
      <div className="flex-align-center gap-8">
        {Icon && <Icon size={18} className="profile-card__icon" />}
        <h3 className="profile-card__title">{title}</h3>
      </div>
    </Card.Header>
    <Card.Body>{children}</Card.Body>
  </Card>
);

/**
 * Datos "etiqueta — valor" en filas, como la ficha de una empresa en el panel
 * de Usuarios. Un dato sin valor no se omite: se muestra como "Sin información"
 * (o `missingLabel`) para que se vea qué falta.
 *
 * @param {Array<{ label: string, value?: string|string[], missingLabel?: string }>} facts
 */
export const FactList = ({ facts }) => {
  if (facts.length === 0) return null;

  return (
    <dl className="profile-facts">
      {facts.map(({ label, value, missingLabel = "Sin información" }) => {
        const hasValue = value && (!Array.isArray(value) || value.length);
        return (
          <div className="profile-facts__row" key={label}>
            <dt>{label}</dt>
            <dd className={hasValue ? undefined : "profile-facts__missing"}>
              {hasValue ? (Array.isArray(value) ? value.join(", ") : value) : missingLabel}
            </dd>
          </div>
        );
      })}
    </dl>
  );
};

export default ProfileCard;
