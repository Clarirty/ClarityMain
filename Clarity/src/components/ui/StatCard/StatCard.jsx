import React from "react";
import Card from "../Card/Card";
import "./StatCard.css";

/**
 * StatCard - Componente global para mostrar métricas resumidas
 * 
 * @param {ReactNode} icon    - Icono de lucide-react
 * @param {string} label      - Título de la métrica (ej: "Total Alumnos")
 * @param {string|number} value - Valor de la métrica
 * @param {string} variant    - 'primary' | 'success' | 'warning' | 'info' | 'danger'
 * @param {string} trend      - Opcional: texto de tendencia (ej: "+12%")
 */
/**
 * StatCard - Componente global unificado para métricas resumidas
 */
export const StatCard = ({ 
  icon, 
  label, 
  value, 
  variant = "primary", // 'primary' | 'success' | 'warning' | 'info' | 'danger' | 'purple'
  color,               // alias para variant (retrocompatibilidad)
  trend,               // { type: 'up' | 'down', value: '+12%' } o string
  className = "" 
}) => {
  const activeVariant = variant || color || "primary";
  
  return (
    <Card className={`stat-card stat-card--${activeVariant} ${className}`} hoverable>
      {icon && (
        <div className="stat-card-icon">
          {icon}
        </div>
      )}
      <div className="stat-card-content">
        <span className="stat-card-label">{label}</span>
        <div className="stat-card-value-group">
          <span className="stat-card-value">{value}</span>
          {trend && (
            <span className={`stat-card-trend stat-card-trend--${trend.type || 'up'}`}>
              {typeof trend === 'string' ? trend : trend.value}
            </span>
          )}
        </div>
      </div>
    </Card>
  );
};
