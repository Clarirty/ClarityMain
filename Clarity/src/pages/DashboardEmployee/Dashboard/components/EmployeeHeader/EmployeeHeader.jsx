import React from 'react';

const todayLabel = () => {
  const text = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()).replace(',', '');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Saludo del dashboard: nombre, fecha de hoy y cargo (nunca el rol interno). */
const EmployeeHeader = ({ employee }) => {
  if (!employee) return null;
  const displayName = employee.firstName
    || (employee.full_name ? employee.full_name.split(' ')[0] : null)
    || (employee.name ? employee.name.split(' ')[0] : null)
    || 'Usuario';

  return (
    <header className="employee-header">
      <h1 className="employee-header__title">Hola, {displayName}</h1>
      <p className="employee-header__subtitle">
        {todayLabel()}{employee.cargo ? ` · ${employee.cargo}` : ''}
      </p>
    </header>
  );
};

export default EmployeeHeader;
