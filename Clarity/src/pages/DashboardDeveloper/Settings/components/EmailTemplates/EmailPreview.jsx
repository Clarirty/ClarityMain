import React, { useEffect, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { apiRequest } from "@/lib/apiRequest";

const VIEWS = [
  { id: "desktop", label: "Escritorio", icon: <Monitor size={15} aria-hidden="true" /> },
  { id: "mobile", label: "Móvil", icon: <Smartphone size={15} aria-hidden="true" /> },
];

/**
 * Cómo llega el correo. Con cambios sin guardar pide al servidor la vista del borrador (sin guardarlo),
 * un instante después de dejar de escribir; sin cambios muestra la versión guardada.
 */
const EmailPreview = ({ email, draft, changed }) => {
  const [view, setView] = useState("desktop");
  const [live, setLive] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!changed) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      apiRequest(`/templates/${email.id}/preview`, { method: "POST", body: draft })
        .then((data) => { if (!cancelled) { setLive(data); setFailed(false); } })
        .catch(() => { if (!cancelled) setFailed(true); });
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [email.id, draft, changed]);

  const shown = changed && live ? live : { subject: email.subject, html: email.html };

  return (
    <div className="email-preview-box">
      <div className="email-preview-box__bar">
        <p className="email-section">Vista previa {changed && <span className="email-texts__badge">Con tus cambios</span>}</p>
        <div className="email-preview-box__views" role="group" aria-label="Tamaño de la vista previa">
          {VIEWS.map((item) => (
            <button key={item.id} type="button" aria-pressed={view === item.id} onClick={() => setView(item.id)}>
              {item.icon} {item.label}
            </button>
          ))}
        </div>
      </div>
      <p className="email-preview-box__subject"><span>Asunto</span> {shown.subject}</p>
      {failed && <p className="email-preview-box__error" role="status">No pudimos actualizar la vista previa; se muestra la última.</p>}
      <iframe
        className={`email-preview email-preview--${view}`}
        title={`Vista previa: ${email.name}`}
        srcDoc={shown.html}
        sandbox=""
      />
    </div>
  );
};

export default EmailPreview;
