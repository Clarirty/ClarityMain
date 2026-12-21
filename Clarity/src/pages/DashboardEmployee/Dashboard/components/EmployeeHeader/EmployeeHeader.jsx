import React from 'react';

/**
 * Componente que muestra el encabezado del empleado.
 * @param {Object} props - Propiedades del componente.
 * @param {Object} props.employee - Datos del empleado.
 * @param {string} props.employee.firstName - Nombre del empleado.
 * @param {string} props.employee.role - Rol del empleado.
 * @param {string} props.employee.cargo - Cargo de la persona.
 */
const EmployeeHeader = ({ employee }) => {
  if (!employee) return null;

  const displayName = employee.firstName 
    || (employee.full_name ? employee.full_name.split(' ')[0] : null)
    || (employee.name ? employee.name.split(' ')[0] : null)
    || 'Usuario';

  // Se muestra el cargo; el rol crudo («Usuario», «Admin») y un departamento que no existe no le dicen nada a la persona.
  const cargoText = employee.cargo || null;

  return (
    <div className="employee-header">
      <div className="employee-header__welcome">
        <h1>¡Hola, {displayName}! 👋</h1>
        <p className="employee-header__subtitle">
          <span>{cargoText || 'Tu panel de aprendizaje'}</span>
        </p>
      </div>
    </div>
  );
};

export default EmployeeHeader;
