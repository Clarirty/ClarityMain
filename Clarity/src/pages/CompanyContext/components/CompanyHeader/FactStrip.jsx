import React from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui";
import { Skeleton } from "@/components/feedback";

/**
 * Franja horizontal de datos sueltos: la etiqueta arriba y el valor debajo. Los
 * que traen `onEdit` se pueden completar: sin valor muestran "Pendiente" y el
 * botón "Agregar"; con valor, un lápiz para cambiarlo.
 *
 * @param {Array<{ label: string, value?: string, onEdit?: () => void }>} facts
 * @param {boolean} [loading] - Mientras carga, el valor se ve como skeleton
 */
const FactStrip = ({ facts, loading = false }) => (
  <dl className="fact-strip">
    {facts.map(({ label, value, onEdit }) => (
      <div className="fact-strip__item" key={label}>
        <dt>{label}</dt>
        <dd>
          {loading ? (
            <Skeleton width={120} height={32} />
          ) : value ? (
            <>
              <span className="fact-strip__value">{value}</span>
              {onEdit && (
                <button type="button" className="fact-strip__edit" onClick={onEdit} aria-label={`Editar ${label.toLowerCase()}`}>
                  <Pencil size={13} />
                </button>
              )}
            </>
          ) : (
            <>
              <span className="fact-strip__pending">Pendiente</span>
              {onEdit && (
                <Button variant="outline" size="sm" iconLeft={<Plus size={14} />} onClick={onEdit}>
                  Agregar
                </Button>
              )}
            </>
          )}
        </dd>
      </div>
    ))}
  </dl>
);

export default FactStrip;
