import React, { useEffect, useRef, useState } from "react";
import { Bold, RotateCcw, Save, Undo2 } from "lucide-react";
import { Button } from "@/components/ui";
import { Select } from "@/components/form";
import { useConfirm, useToast } from "@/components/feedback";
import { apiRequest } from "@/lib/apiRequest";
import { useInFlight } from "@/hooks/useInFlight";

const MAX = { subject: 200, heading: 120, intro: 2000, outro: 2000 };

const FIELDS = [
  { key: "subject", label: "Asunto", rows: 1, group: "Cómo llega a la bandeja" },
  { key: "heading", label: "Título dentro del correo", rows: 1, group: "Lo que dice el correo" },
  { key: "intro", label: "Mensaje principal", rows: 4, group: "Lo que dice el correo" },
  { key: "outro", label: "Mensaje final", rows: 3, group: "Lo que dice el correo" },
];

/**
 * Edición de los textos de un correo (asunto, título y mensajes). El resto del correo (datos,
 * botones, pie) no cambia. Texto plano: `{{dato}}` se llena solo al enviar, `**texto**` va en
 * negrita y una línea en blanco separa párrafos; cada campo trae su menú «Insertar dato» y, los
 * mensajes, un botón de negrita. Al guardar, el servidor devuelve el correo ya actualizado con su
 * vista previa.
 */
const EmailTextsForm = ({ email, onSaved, onCancel, onDraftChange }) => {
  const toast = useToast();
  const { confirm, confirmDialog } = useConfirm();
  const { run, busy } = useInFlight();
  const fields = FIELDS.filter((field) => email.defaults[field.key] !== undefined);
  const [draft, setDraft] = useState(email.texts);
  const inputs = useRef({});

  const changed = fields.some((field) => draft[field.key] !== email.texts[field.key]);

  // El padre usa el borrador para la vista previa en vivo y para la prueba de envío.
  useEffect(() => { onDraftChange?.(draft, changed); }, [draft, changed, onDraftChange]);

  // Reemplaza la selección de un campo (o inserta en el cursor) y deja el cursor/selección donde corresponde.
  function edit(fieldKey, build) {
    const input = inputs.current[fieldKey];
    const text = draft[fieldKey];
    const start = input?.selectionStart ?? text.length;
    const end = input?.selectionEnd ?? start;
    const { value, from, to } = build(text.slice(start, end));
    setDraft((current) => ({ ...current, [fieldKey]: text.slice(0, start) + value + text.slice(end) }));
    requestAnimationFrame(() => { input?.focus(); input?.setSelectionRange(start + from, start + to); });
  }

  const insertVariable = (fieldKey, variableKey) =>
    edit(fieldKey, () => {
      const token = `{{${variableKey}}}`;
      return { value: token, from: token.length, to: token.length };
    });

  // Sin texto seleccionado deja «texto» marcado para escribir encima.
  const makeBold = (fieldKey) =>
    edit(fieldKey, (selected) => {
      const inner = selected || "texto";
      return { value: `**${inner}**`, from: 2, to: 2 + inner.length };
    });

  const save = () =>
    run(async () => {
      try {
        const updated = await apiRequest(`/templates/${email.id}`, { method: "PUT", body: draft });
        toast.success("Correo actualizado.");
        onSaved(updated);
      } catch (cause) {
        toast.error(cause.message || "No pudimos guardar el correo.");
      }
    }, "save");

  const restore = async () => {
    const confirmed = await confirm({
      title: "Restaurar el texto original",
      description: "El correo volverá a usar los textos que trae la app. Lo que escribiste se pierde.",
      confirmLabel: "Restaurar",
    });
    if (!confirmed) return undefined;
    return run(async () => {
      try {
        onSaved(await apiRequest(`/templates/${email.id}`, { method: "DELETE" }));
        toast.success("Se restauró el texto original.");
      } catch (cause) {
        toast.error(cause.message || "No pudimos restaurar el correo.");
      }
    }, "restore");
  };

  return (
    <form className="email-texts" onSubmit={(event) => { event.preventDefault(); if (changed) save(); }}>
      {[...new Set(fields.map((field) => field.group))].map((group) => (
      <section key={group} className="email-texts__group" aria-label={group}>
        <h4 className="email-texts__group-title">
          {group}
          {group === fields[0].group && email.customized && <span className="email-texts__badge">Editado</span>}
        </h4>
      {fields.filter((field) => field.group === group).map((field) => (
        <div key={field.key} className="email-texts__field">
          <div className="email-texts__field-head">
            <label htmlFor={`email-text-${field.key}`}>{field.label} <small>{draft[field.key].length}/{MAX[field.key]}</small></label>
            <div className="email-texts__tools">
              {field.rows > 1 && (
                <button type="button" className="email-tool" disabled={busy} onClick={() => makeBold(field.key)} aria-label={`Negrita en ${field.label}`} title="Negrita">
                  <Bold size={14} aria-hidden="true" />
                </button>
              )}
              <Select className="email-tool--select" value="" disabled={busy} ariaLabel={`Insertar dato en ${field.label}`}
                placeholder="Insertar dato…" onChange={value => insertVariable(field.key, value)}
                options={email.variables.map(variable => ({ value: variable.key, label: variable.description }))} />
            </div>
          </div>
          <textarea
            id={`email-text-${field.key}`}
            ref={(node) => { inputs.current[field.key] = node; }}
            rows={field.rows}
            value={draft[field.key]}
            disabled={busy}
            maxLength={MAX[field.key]}
            // Asunto y título van en una sola línea: Enter no añade otra.
            onKeyDown={(event) => { if (field.rows === 1 && event.key === "Enter") event.preventDefault(); }}
            onChange={(event) => setDraft((current) => ({ ...current, [field.key]: event.target.value }))}
          />
        </div>
      ))}
      </section>
      ))}
      <div className="email-texts__actions">
        <span className="email-texts__status" role="status">{changed ? "Cambios sin guardar" : "Todo guardado"}</span>
        <Button type="button" variant="ghost" iconLeft={<Undo2 size={16} />} disabled={busy} onClick={onCancel}>Cancelar</Button>
        <Button type="button" variant="ghost" iconLeft={<RotateCcw size={16} />} disabled={busy || !email.customized} onClick={restore}>Restaurar original</Button>
        <Button type="submit" iconLeft={<Save size={16} />} loading={busy} disabled={!changed}>Guardar cambios</Button>
      </div>
      {confirmDialog}
    </form>
  );
};

export default EmailTextsForm;
