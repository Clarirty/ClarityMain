import React from "react";
import { Card } from "@/components/ui";
import "./DashboardCard.css";

/**
 * DashboardCard — tarjeta del dashboard con cabecera (icono opcional, título, subtítulo y acción).
 * Una sola definición para las tarjetas de tickets, contenido y actividad.
 *
 * @param {string} title      - Título de la tarjeta
 * @param {string} subtitle   - Descripción corta bajo el título
 * @param {node}   icon       - Icono (se muestra dentro de un `IconTile`)
 * @param {node}   action     - Elemento a la derecha de la cabecera (Button, Badge…)
 * @param {string} className  - Clases adicionales para la tarjeta
 */
const DashboardCard = ({ title, subtitle, icon, action, className = "", children }) => (
  <Card className={["dashboard-card", className].filter(Boolean).join(" ")} padding="none">
    <header className="dashboard-card__header">
      <div className="dashboard-card__heading">
        {icon && <IconTile>{icon}</IconTile>}
        <div>
          <h3 className="dashboard-card__title">{title}</h3>
          {subtitle && <p className="dashboard-card__subtitle">{subtitle}</p>}
        </div>
      </div>
      {action}
    </header>
    {children}
  </Card>
);

/**
 * IconTile — cuadro de 40 px con un icono; el fondo es un tinte del color del icono.
 * @param {string} tone - "primary" | "violet" | "success"
 */
export const IconTile = ({ tone = "primary", children }) => (
  <span className={`dashboard-icon-tile dashboard-icon-tile--${tone}`}>{children}</span>
);

export default DashboardCard;
