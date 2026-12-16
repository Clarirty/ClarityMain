import React from 'react';

/** Tarjeta base del informe: título, explicación de qué se ve y cuerpo. */
export default function ReportCard({ title, subtitle, aside, className = '', children }) {
  return (
    <section className={`mr-card ${className}`.trim()} aria-label={title}>
      <header className="mr-card__header">
        <div>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** Mensaje cuando una tarjeta no tiene datos que mostrar. */
export const CardEmpty = ({ children }) => <div className="mr-empty">{children}</div>;
