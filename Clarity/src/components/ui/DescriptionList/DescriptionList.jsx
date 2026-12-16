import React from "react";
import "./DescriptionList.css";

/**
 * DescriptionList — pares «etiqueta → valor» (origen de un registro, ficha de una persona o empresa).
 * Con `columns={2}` se reparte en dos columnas en pantallas anchas y vuelve a una sola en las angostas.
 *
 * @param {Array<{label: string, value: React.ReactNode, wide?: boolean}>} items - `wide` ocupa todo el ancho (valores largos)
 * @param {1|2} [columns=1]
 */
const DescriptionList = ({ items, columns = 1, className = "" }) => (
  <dl className={["description-list", columns === 2 && "description-list--2", className].filter(Boolean).join(" ")}>
    {items.filter(item => item.value != null && item.value !== "").map(item => (
      <div key={item.label} className={`description-list__item${item.wide ? " description-list__item--wide" : ""}`}>
        <dt>{item.label}</dt>
        <dd>{item.value}</dd>
      </div>
    ))}
  </dl>
);

export default DescriptionList;
