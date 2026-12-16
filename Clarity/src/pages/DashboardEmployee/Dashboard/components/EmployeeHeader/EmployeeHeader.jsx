import React from 'react';

/**
 * Componente que muestra el encabezado del empleado.
 * @param {Object} props - Propiedades del componente.
 * @param {Object} props.employee - Datos del empleado.
 * @param {string} props.employee.firstName - Nombre del empleado.
 * @param {string} props.employee.role - Rol del empleado.
 * @param {string} props.employee.department - Departamento del empleado.
 */
const EmployeeHeader = ({ employee }) => {
  if (!employee) return null;

  const displayName = employee.firstName 
    || (employee.full_name ? employee.full_name.split(' ')[0] : null)
    || (employee.name ? employee.name.split(' ')[0] : null)
    || 'Usuario';

  const roleText = employee.role || 'Empleado';
  const deptText = employee.department || 'General';

  return (
    <div className="employee-header">
      <div className="employee-header__welcome">
        <h1>¡Hola, {displayName}! 👋</h1>
        <p className="employee-header__subtitle">
          <span>{roleText}</span>
          <span className="employee-header__dot">•</span>
          <span>{deptText}</span>
        </p>
      </div>
    </div>
  );
};

export default EmployeeHeader;
