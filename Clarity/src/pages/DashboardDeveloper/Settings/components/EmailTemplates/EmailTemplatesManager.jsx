import React, { useCallback, useEffect, useState } from "react";
import { Mail, Send, AlertTriangle, Info, RotateCcw, Clock, Users, AtSign, Pencil, Eye, EyeOff, Lightbulb } from "lucide-react";
import { apiRequest } from "@/lib/apiRequest";
import { Alert, Spinner, useConfirm, useToast } from "@/components/feedback";
import { Button, Carousel, EmptyState } from "@/components/ui";
import { Input } from "@/components/form";
import { useInFlight } from "@/hooks/useInFlight";
import EmailTextsForm from "./EmailTextsForm";
import EmailPreview from "./EmailPreview";
import "./EmailTemplatesManager.css";

const Fact = ({ icon, label, children }) => (
  <div className="email-fact">
    <span className="email-fact__icon" aria-hidden="true">{icon}</span>
    <div>
      <span className="email-fact__label">{label}</span>
      <p>{children}</p>
    </div>
  </div>
);

// Guía de la edición: cómo se escribe un texto y qué datos trae este correo.
const EditingGuide = ({ variables }) => (
  <aside className="email-guide" aria-label="Guía para editar">
    <p className="email-section"><Lightbulb size={16} aria-hidden="true" /> Cómo escribir los textos</p>
    <ul className="email-guide__tips">
      <li>Los datos se llenan solos al enviar: usa «Insertar dato…» en cada campo.</li>
      <li>Selecciona texto y pulsa <strong>B</strong> para ponerlo en negrita.</li>
      <li>Una línea en blanco separa párrafos.</li>
      <li>Solo texto: no se admite HTML.</li>
    </ul>
    <p className="email-section">Datos de este correo</p>
    <ul className="email-variables">
      {variables.map(variable => (
        <li key={variable.key}><code>{variable.key}</code><span>{variable.description}</span></li>
      ))}
    </ul>
  </aside>
);

const LAST_ADDRESS_KEY = "clarity:email-test-address";
const rememberedAddress = () => {
  try { return localStorage.getItem(LAST_ADDRESS_KEY) || ""; } catch { return ""; }
};

/**
 * Correos que Clarity Learning envía de verdad (la lista sale del backend, de
 * services/email/emailCatalog.js). Se editan con su vista previa en vivo al lado y
 * se pueden probar enviándolos, con datos de ejemplo, a cualquier dirección.
 */
const EmailTemplatesManager = () => {
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const [emails, setEmails] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [testAddress, setTestAddress] = useState(rememberedAddress);
  // Lo que se está escribiendo en el formulario del correo abierto (borrador y si difiere de lo guardado).
  const [editing, setEditing] = useState({ draft: null, changed: false });
  // Por defecto solo se ve el correo; "Editar textos" abre el editor y la vista previa se muestra al lado a pedido.
  const [mode, setMode] = useState("preview");
  const [showPreview, setShowPreview] = useState(false);
  const { run, busy: isSending } = useInFlight();

  useEffect(() => {
    let cancelled = false;
    apiRequest("/templates")
      .then(data => {
        if (cancelled) return;
        setEmails(data);
        setSelectedId(current => current ?? data[0]?.id ?? null);
        setError("");
      })
      .catch(cause => { if (!cancelled) setError(cause.message || "No pudimos cargar los correos."); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const retry = useCallback(() => { setIsLoading(true); setError(""); setReloadKey(key => key + 1); }, []);
  const onDraftChange = useCallback((draft, changed) => setEditing({ draft, changed }), []);

  function closeEditor() {
    setEditing({ draft: null, changed: false });
    setMode("preview");
    setShowPreview(false);
  }

  // Salir del editor o cambiar de correo con texto sin guardar pide confirmación.
  async function discardChanges(description, confirmLabel) {
    if (!editing.changed) return true;
    return confirm({ title: "Tienes cambios sin guardar", description, confirmLabel });
  }

  async function selectEmail(id) {
    if (id === selectedId) return;
    if (!(await discardChanges("Si abres otro correo, lo que escribiste en este se pierde.", "Descartar y cambiar"))) return;
    closeEditor();
    setSelectedId(id);
  }

  async function cancelEdit() {
    if (await discardChanges("Si sales del editor, lo que escribiste se pierde.", "Descartar cambios")) closeEditor();
  }

  const current = emails.find(email => email.id === selectedId) || emails[0];
  // El servidor devuelve el correo ya actualizado (textos, asunto y vista previa).
  // Al guardar (o restaurar) el editor se esconde y queda la vista previa del correo actualizado.
  const handleSaved = updated => {
    setEmails(list => list.map(email => (email.id === updated.id ? updated : email)));
    closeEditor();
  };

  function handleSendTest(event) {
    event.preventDefault();
    const address = testAddress.trim();
    if (!address) { toast.error("Escribe el correo al que quieres enviar la prueba."); return undefined; }
    // Un doble clic en "Enviar prueba" no manda dos correos.
    return run(async () => {
      try {
        // Con cambios sin guardar se prueba el borrador; si no, el texto guardado.
        const texts = editing.changed ? editing.draft : undefined;
        await apiRequest("/templates/test", { method: "POST", body: { email: address, templateId: current.id, texts } });
        try { localStorage.setItem(LAST_ADDRESS_KEY, address); } catch { /* sin almacenamiento: no se recuerda */ }
        toast.success(`Correo de prueba enviado a ${address}.`);
      } catch (cause) {
        toast.error(cause.message || "No se pudo enviar el correo de prueba.");
      }
    });
  }

  if (isLoading) {
    return <div className="email-center" role="status"><Spinner size="lg" /><p>Cargando correos...</p></div>;
  }

  if (error || !current) {
    return (
      <EmptyState
        icon={<Info size={32} />}
        title="No pudimos cargar los correos"
        description={error || "Todavía no hay correos registrados."}
        action={<Button variant="outline" iconLeft={<RotateCcw size={16} />} onClick={retry}>Reintentar</Button>}
      />
    );
  }

  // Los avisos que se repiten en todos los correos (por ejemplo, falta la clave de Resend) son de la
  // configuración general: se dicen una vez arriba y no marcan cada correo como "Revisar".
  const shared = emails.length > 1 ? emails[0].warnings.filter(text => emails.every(email => email.warnings.includes(text))) : [];
  const ownWarnings = email => email.warnings.filter(text => !shared.includes(text));
  const currentWarnings = ownWarnings(current);

  return (
    <div className="email-center-layout fade-in">
      {shared.length > 0 && (
        <Alert variant="warning" icon={<AlertTriangle size={18} />} title="Revisa la configuración de correo">
          <ul className="email-warnings">{shared.map(text => <li key={text}>{text}</li>)}</ul>
        </Alert>
      )}
      <div className="email-templates">
        <aside className="email-list" aria-label="Correos que envía la app">
          <div className="email-list__head">
            <h3>Correos en uso</h3>
            <span className="email-list__count">{emails.length}</span>
          </div>
          <Carousel label="Correos en uso" itemWidth={270}>
          {emails.map(email => {
            const needsReview = ownWarnings(email).length > 0;
            return (
              <button
                key={email.id} type="button"
                className={`email-item${email.id === current.id ? " email-item--active" : ""}`}
                onClick={() => selectEmail(email.id)}
                aria-current={email.id === current.id ? "true" : undefined}
              >
                <span className="email-item__icon" aria-hidden="true"><Mail size={18} /></span>
                <span className="email-item__text">
                  <strong>{email.name}</strong>
                  <small>{email.summary}</small>
                </span>
                <span className="email-item__badges">
                  {needsReview && <span className="email-item__status email-item__status--warn"><AlertTriangle size={13} aria-hidden="true" /> Revisar</span>}
                  {email.customized && <span className="email-item__status email-item__status--edited"><Pencil size={12} aria-hidden="true" /> Editado</span>}
                </span>
              </button>
            );
          })}
          </Carousel>
        </aside>

        <section className="email-detail">
          <header className="email-detail__header">
            <div>
              <h2>{current.name}</h2>
              <p>Se envía automáticamente desde la app.</p>
            </div>
            {mode === "preview" ? (
              <Button iconLeft={<Pencil size={16} />} onClick={() => setMode("edit")}>Editar textos</Button>
            ) : (
              <Button variant="outline" iconLeft={showPreview ? <EyeOff size={16} /> : <Eye size={16} />} aria-pressed={showPreview} onClick={() => setShowPreview(value => !value)}>
                {showPreview ? "Ocultar vista previa" : "Ver vista previa"}
              </Button>
            )}
          </header>

          {currentWarnings.length > 0 && (
            <Alert variant="warning" icon={<AlertTriangle size={18} />} title="Revisa este correo">
              <ul className="email-warnings">{currentWarnings.map(text => <li key={text}>{text}</li>)}</ul>
            </Alert>
          )}

          <details className="email-details">
            <summary>Detalles del envío</summary>
            <div className="email-facts">
              <Fact icon={<Clock size={18} />} label="Cuándo se envía">{current.trigger}</Fact>
              <Fact icon={<Users size={18} />} label="Quién lo recibe">{current.recipient}</Fact>
              <Fact icon={<AtSign size={18} />} label="Remitente">{current.from}</Fact>
            </div>
          </details>

          <div className={`email-workspace${mode === "edit" ? (showPreview ? " email-workspace--split" : " email-workspace--edit") : ""}`}>
            {mode === "edit" && (
              <EmailTextsForm key={`${current.id}:${JSON.stringify(current.texts)}`} email={current} onSaved={handleSaved} onCancel={cancelEdit} onDraftChange={onDraftChange} />
            )}

            <div className="email-side">
              {(mode === "preview" || showPreview) && <EmailPreview key={current.id} email={current} draft={editing.draft} changed={editing.changed} />}
              {mode === "edit" && !showPreview && <EditingGuide variables={current.variables} />}

              <form className="email-test" onSubmit={handleSendTest}>
                <label htmlFor="email-test-address"><Send size={16} aria-hidden="true" /> Enviarme una prueba</label>
                <p className="email-test__hint">{editing.changed ? "Se envía con los cambios que estás escribiendo." : "Se envía el texto guardado."}</p>
                <div className="email-test__row">
                  <Input
                    id="email-test-address" type="email" value={testAddress} onChange={event => setTestAddress(event.target.value)}
                    placeholder="tu@correo.com" disabled={isSending} aria-label="Correo de destino de la prueba" fullWidth
                  />
                  <Button type="submit" loading={isSending} disabled={!testAddress.trim()}>Enviar prueba</Button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </div>
      {confirmDialog}
    </div>
  );
};

export default EmailTemplatesManager;
