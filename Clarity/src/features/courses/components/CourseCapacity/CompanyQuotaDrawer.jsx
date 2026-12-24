import React, { useState } from "react";
import { LifeBuoy } from "lucide-react";
import { Button, SlideOver } from "@/components/ui";
import { QuotaRequestDialog } from "../CourseQuotaPanel";
import "./CourseCapacityDrawer.css";

/** Cupo de cursos propios de la empresa (solo consulta) con el ticket para pedir más. */
export default function CompanyQuotaDrawer({ quota, onClose }) {
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState(false);
  const share = quota.limit > 0 ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : 100;
  return (
    <SlideOver isOpen onClose={onClose} title="Capacidad de creación" description="Cursos propios por organización" size="md">
      <div className="course-capacity">
        <div className="course-capacity__card">
          <span>Cursos propios de tu empresa</span>
          <strong>{quota.used} / {quota.limit}</strong>
          <div className="course-capacity__bar" role="progressbar" aria-label="Cupo usado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share}><i style={{ width: `${share}%` }} /></div>
        </div>
        <p className="course-capacity__text">Cuentan los publicados y los borradores. Los cursos de Clarity no cuentan.</p>
        {sent
          ? <p className="course-capacity__text" role="status">Ticket enviado: sigue la respuesta en Soporte.</p>
          : <Button variant="outline" iconLeft={<LifeBuoy size={16} />} onClick={() => setAsking(true)}>Pedir más cupo a Clarity</Button>}
      </div>
      {asking && <QuotaRequestDialog onSent={() => { setSent(true); setAsking(false); }} onClose={() => setAsking(false)} />}
    </SlideOver>
  );
}
