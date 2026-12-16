import React from "react";
import "./Tabs.css";

/**
 * Tabs — Componente global para navegación por pestañas
 *
 * @param {Array<{id: string, label: React.ReactNode, count?: number}>} tabs - Lista de pestañas disponibles (el label puede llevar un icono; `count` agrega un contador)
 * @param {string} activeTab - ID de la pestaña actualmente activa
 * @param {Function} onChange - Callback que recibe el ID de la pestaña seleccionada
 * @param {"pill"|"line"} [variant="pill"] - "pill": bloque con la pestaña activa elevada (navegación de un módulo); "line": subrayado, para pestañas dentro de un panel
 * @param {"md"|"sm"} [size="md"] - "sm" compacta las pestañas (filtros y selectores de variante)
 * @param {string} [ariaLabel] - Nombre accesible del grupo de pestañas
 */
const Tabs = ({ tabs, activeTab, onChange, variant = "pill", size = "md", ariaLabel }) => {
  const modifiers = [variant !== "pill" && `module-tabs--${variant}`, size !== "md" && `module-tabs--${size}`].filter(Boolean).join(" ");
  return (
    <div className={`module-tabs-wrapper ${variant !== "pill" ? `module-tabs-wrapper--${variant}` : ""}`}>
      <div className={`module-tabs ${modifiers}`} role="tablist" aria-label={ariaLabel}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`tab-button ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
            {tab.count != null && <span className="tab-count">{tab.count}</span>}
          </button>
        ))}
      </div>
    </div>
  );
};

export default Tabs;
