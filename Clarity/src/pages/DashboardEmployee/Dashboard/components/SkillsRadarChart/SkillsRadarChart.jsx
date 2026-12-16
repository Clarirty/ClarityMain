import React from 'react';
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, Legend } from 'recharts';

/**
 * SkillsRadarChart — Gráfico de radar (Recharts) que compara el nivel actual de 
 * habilidades del empleado frente al nivel requerido o esperado por la empresa.
 *
 * @param {Array} data - Datos para alimentar el RadarChart
 */
const SkillsRadarChart = ({ data }) => {
  return (
    <div className="panel-card skills-radar-card">
      <h3>Competencias evaluadas</h3>
      <div className="skills-radar-card__plot">
        {data.length ? <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="68%" data={data}>
            <PolarGrid stroke="var(--ink-200)" />
            <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--ink-700)', fontSize: 12, fontWeight: 500 }} />
            <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} stroke="var(--ink-300)" />
            {data.some(item => item.B !== null && item.B !== undefined) && <Radar name="Examen anterior" dataKey="B" stroke="var(--ink-400)" fill="var(--ink-400)" fillOpacity={0.14} strokeDasharray="4 3" />}
            <Radar name="Último examen" dataKey="A" stroke="var(--blue-700)" fill="var(--blue-700)" fillOpacity={0.38} />
            <Legend wrapperStyle={{ fontSize: '13px', fontWeight: 600, paddingTop: '10px' }} />
          </RadarChart>
        </ResponsiveContainer> : <div className="dashboard-data-empty">Completa un diagnóstico para ver resultados por competencia.</div>}
      </div>
    </div>
  );
};

export default SkillsRadarChart;
